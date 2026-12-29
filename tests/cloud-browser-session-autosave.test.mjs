import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const start = readFileSync(new URL("../scripts/start-cloud-desktop.sh", import.meta.url), "utf8");
const autosave = readFileSync(new URL("../scripts/cloud-browser-session-autosave.sh", import.meta.url), "utf8");
const stop = readFileSync(new URL("../scripts/stop-cloud-desktop.sh", import.meta.url), "utf8");
const cli = readFileSync(new URL("../scripts/cloud-browser-session.mjs", import.meta.url), "utf8");
const sessionEnv = readFileSync(new URL("../scripts/cloud-browser-session-env.sh", import.meta.url), "utf8");

test("Chrome runs in a dedicated process group for safe freeze-and-snapshot checkpoints", () => {
  assert.ok(start.includes("setsid google-chrome"));
  assert.ok(start.includes("chrome.pid"));
  assert.ok(autosave.includes("ps -o pgid="));
  assert.ok(autosave.includes('kill -STOP -- "-$pgid"'));
  assert.ok(autosave.includes('kill -CONT -- "-$CHROME_PID"'));
});

test("encrypted profile checkpointing requires a Codespaces secret and uses a stable default scope", () => {
  assert.ok(sessionEnv.includes('version="${CLOUD_BROWSER_SESSION_KEY_VERSION:-1}"'));
  assert.ok(sessionEnv.includes('${!CLOUD_BROWSER_SESSION_KEY_V*}'));
  assert.ok(sessionEnv.includes("CLOUD_BROWSER_SESSION_KEY_V[0-9]+"));
  assert.ok(start.includes("CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED"));
  assert.ok(start.includes("CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}"));
  assert.ok(cli.includes("CLOUD_BROWSER_SESSION_KEY_V${keyVersion}"));
  assert.ok(cli.includes("active_session_key_version_not_configured"));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_PROVIDER || "chrome"'));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_ACCOUNT_ID || "primary"'));
  assert.ok(start.includes("cloud-browser-session-autosave.sh"));
  assert.ok(autosave.includes("cloud-browser-session.mjs checkpoint"));
  assert.ok(autosave.includes("Encrypted browser checkpointing requires an active versioned key and stable owner scope."));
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


test("cloud desktop start and stop refuse a symlinked state directory", () => {
  assert.ok(start.includes('if [[ -L "$STATE_DIR" ]]'));
  assert.ok(start.includes('[[ ! -d "$STATE_DIR" || -L "$STATE_DIR" ]]'));
  assert.ok(stop.includes('if [[ -L "$STATE_DIR" ]]'));
});


test("session keys are removed from desktop environments and restored only for vault subprocesses", () => {
  const helperPath = new URL("../scripts/cloud-browser-session-env.sh", import.meta.url).pathname;
  const result = spawnSync("bash", ["-c", String.raw`
    set -euo pipefail
    source "$1"
    export CLOUD_BROWSER_SESSION_KEY=synthetic-v1
    export CLOUD_BROWSER_SESSION_KEY_V2=synthetic-v2
    export CLOUD_BROWSER_SESSION_KEY_V1000=synthetic-unsupported-version
    export CLOUD_BROWSER_SESSION_KEY_VERSION=2
    cloud_browser_capture_session_env
    [[ "$CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED" == "true" ]]
    if env | grep -q '^CLOUD_BROWSER_SESSION_KEY'; then exit 11; fi
    (
      cloud_browser_export_session_env
      [[ "$CLOUD_BROWSER_SESSION_KEY" == "synthetic-v1" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_V2" == "synthetic-v2" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_V1000" == "synthetic-unsupported-version" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_VERSION" == "2" ]]
    )
    if env | grep -q '^CLOUD_BROWSER_SESSION_KEY'; then exit 12; fi
  `, "session-env-test", helperPath], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "session key environment isolation failed");
  assert.ok(start.indexOf("cloud_browser_capture_session_env") < start.indexOf("Xvfb"));
  assert.ok(start.includes("exec node scripts/cloud-browser-session.mjs restore"));
  assert.ok(start.includes("exec bash scripts/cloud-browser-session-autosave.sh"));
  const chromeLaunch = start.slice(start.indexOf('DISPLAY="$DISPLAY_NUM" setsid google-chrome'), start.indexOf("CHROME_PID=$!"));
  assert.doesNotMatch(chromeLaunch, /CLOUD_BROWSER_SESSION_KEY/);
  assert.ok(autosave.indexOf("cloud_browser_capture_session_env") < autosave.indexOf('sleep "$INTERVAL"'));
  assert.ok(autosave.includes("exec timeout 45s node scripts/cloud-browser-session.mjs checkpoint"));
  assert.ok(stop.indexOf("cloud_browser_capture_session_env") < stop.indexOf("kill -TERM"));
  assert.ok(stop.includes("exec node scripts/cloud-browser-session.mjs save"));
  assert.ok(sessionEnv.includes("unset \"$name\""));
});
));
  assert.ok(start.includes("CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED"));
  assert.ok(start.includes("CLOUD_BROWSER_OWNER_ID:-${CODESPACE_NAME:-}"));
  assert.ok(cli.includes("CLOUD_BROWSER_SESSION_KEY_V${keyVersion}"));
  assert.ok(cli.includes("active_session_key_version_not_configured"));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_PROVIDER || "chrome"'));
  assert.ok(cli.includes('process.env.CLOUD_BROWSER_ACCOUNT_ID || "primary"'));
  assert.ok(start.includes("cloud-browser-session-autosave.sh"));
  assert.ok(autosave.includes("cloud-browser-session.mjs checkpoint"));
  assert.ok(autosave.includes("Encrypted browser checkpointing requires an active versioned key and stable owner scope."));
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


test("cloud desktop start and stop refuse a symlinked state directory", () => {
  assert.ok(start.includes('if [[ -L "$STATE_DIR" ]]'));
  assert.ok(start.includes('[[ ! -d "$STATE_DIR" || -L "$STATE_DIR" ]]'));
  assert.ok(stop.includes('if [[ -L "$STATE_DIR" ]]'));
});


test("session keys are removed from desktop environments and restored only for vault subprocesses", () => {
  const helperPath = new URL("../scripts/cloud-browser-session-env.sh", import.meta.url).pathname;
  const result = spawnSync("bash", ["-c", String.raw`
    set -euo pipefail
    source "$1"
    export CLOUD_BROWSER_SESSION_KEY=synthetic-v1
    export CLOUD_BROWSER_SESSION_KEY_V2=synthetic-v2
    export CLOUD_BROWSER_SESSION_KEY_V1000=synthetic-unsupported-version
    export CLOUD_BROWSER_SESSION_KEY_VERSION=2
    cloud_browser_capture_session_env
    [[ "$CLOUD_BROWSER_ACTIVE_KEY_CONFIGURED" == "true" ]]
    if env | grep -q '^CLOUD_BROWSER_SESSION_KEY'; then exit 11; fi
    (
      cloud_browser_export_session_env
      [[ "$CLOUD_BROWSER_SESSION_KEY" == "synthetic-v1" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_V2" == "synthetic-v2" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_V1000" == "synthetic-unsupported-version" ]]
      [[ "$CLOUD_BROWSER_SESSION_KEY_VERSION" == "2" ]]
    )
    if env | grep -q '^CLOUD_BROWSER_SESSION_KEY'; then exit 12; fi
  `, "session-env-test", helperPath], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "session key environment isolation failed");
  assert.ok(start.indexOf("cloud_browser_capture_session_env") < start.indexOf("Xvfb"));
  assert.ok(start.includes("exec node scripts/cloud-browser-session.mjs restore"));
  assert.ok(start.includes("exec bash scripts/cloud-browser-session-autosave.sh"));
  const chromeLaunch = start.slice(start.indexOf('DISPLAY="$DISPLAY_NUM" setsid google-chrome'), start.indexOf("CHROME_PID=$!"));
  assert.doesNotMatch(chromeLaunch, /CLOUD_BROWSER_SESSION_KEY/);
  assert.ok(autosave.indexOf("cloud_browser_capture_session_env") < autosave.indexOf('sleep "$INTERVAL"'));
  assert.ok(autosave.includes("exec timeout 45s node scripts/cloud-browser-session.mjs checkpoint"));
  assert.ok(stop.indexOf("cloud_browser_capture_session_env") < stop.indexOf("kill -TERM"));
  assert.ok(stop.includes("exec node scripts/cloud-browser-session.mjs save"));
  assert.ok(sessionEnv.includes("unset \"$name\""));
});
