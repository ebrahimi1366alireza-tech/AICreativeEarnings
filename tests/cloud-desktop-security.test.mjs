import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const start = readFileSync(new URL("../scripts/start-cloud-desktop.sh", import.meta.url), "utf8");
const stop = readFileSync(new URL("../scripts/stop-cloud-desktop.sh", import.meta.url), "utf8");
const processIdentity = readFileSync(new URL("../scripts/cloud-browser-process-identity.sh", import.meta.url), "utf8");
const defaultDevcontainer = JSON.parse(readFileSync(new URL("../.devcontainer/devcontainer.json", import.meta.url), "utf8"));
const desktopDevcontainer = JSON.parse(readFileSync(new URL("../.devcontainer/cloud-desktop/devcontainer.json", import.meta.url), "utf8"));

test("only the dedicated desktop Codespaces configuration auto-starts the browser desktop", () => {
  assert.equal(defaultDevcontainer.postStartCommand, undefined);
  assert.ok(desktopDevcontainer.postStartCommand.includes("bash scripts/start-cloud-desktop.sh"));
  assert.ok(desktopDevcontainer.postStartCommand.includes("|| echo"));
});

test("Codespaces exposes the desktop only through a private forwarded port", () => {
  assert.deepEqual(desktopDevcontainer.forwardPorts.includes(6080), true);
  assert.equal(desktopDevcontainer.portsAttributes["6080"].visibility, "private");
  assert.match(start, /WEB_PORT="6080"/);
  assert.match(start, /x11vnc .*?-localhost/s);
});

test("passwordless noVNC refuses to start outside authenticated GitHub Codespaces", () => {
  assert.ok(start.includes('if [[ "${CODESPACES:-}" != "true" ]]'));
  assert.ok(start.indexOf('if [[ "${CODESPACES:-}" != "true" ]]') < start.indexOf("x11vnc -display"));
  assert.match(start, /Refusing to expose noVNC without verified private-port authentication/);
  assert.doesNotMatch(start, /WEB_HOST|Google Cloud Shell/);
});

test("VNC is passwordless only behind Codespaces private-port authentication", () => {
  assert.match(start, /-forever -shared -nopw/);
  assert.equal(desktopDevcontainer.portsAttributes["6080"].visibility, "private");
  assert.ok(start.indexOf('if [[ "${CODESPACES:-}" != "true" ]]') < start.indexOf("x11vnc -display"));
  assert.doesNotMatch(start, /-rfbauth|-passwd\\s+password/i);
});

test("desktop browser profile and VNC credentials are temporary and removed on stop", () => {
  assert.match(start, /cloud-browser-session\.mjs restore/);
  assert.match(start, /CHROME_PROFILE="\$STATE_DIR\/chrome-profile"/);
  assert.match(start, /DISPLAY="\$DISPLAY_NUM" setsid google-chrome/);
  assert.ok(start.includes("--restore-last-session"));
  assert.match(stop, /rm -f "\$STATE_DIR\/pids" "\$STATE_DIR\/x11vnc\.pass" "\$STATE_DIR\/vnc-password"/);
  assert.match(stop, /cloud-browser-session\.mjs save/);
  assert.match(stop, /rm -rf "\$STATE_DIR\/chrome-profile"/);
});

test("stop script validates PIDs, requests graceful shutdown, then force-stops stragglers", () => {
  assert.ok(stop.includes("cloud-browser-process-identity.sh"));
  assert.ok(stop.includes("cloud_browser_process_matches"));
  assert.ok(processIdentity.includes("/proc/$pid/stat"));
  assert.match(stop, /kill -TERM/);
  assert.match(stop, /kill -KILL/);
  assert.ok(stop.indexOf('kill -TERM') < stop.indexOf('rm -rf'));
});

test("desktop scripts explicitly prohibit sensitive account and wallet use", () => {
  assert.match(start, /Never use this environment for passport\/KYC, banking, wallet secrets/);
  assert.match(start, /Do not enter sensitive identity, payment, or wallet data/);
});

test("desktop launcher and shutdown scripts pass Bash syntax validation", () => {
  for (const script of ["../scripts/start-cloud-desktop.sh", "../scripts/stop-cloud-desktop.sh"]) {
    const result = spawnSync("bash", ["-n", new URL(script, import.meta.url).pathname], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || `bash -n failed for ${script}`);
  }
});

test("partial desktop startup failure saves an encrypted profile before plaintext cleanup", () => {
  const cleanup = start.slice(start.indexOf("cleanup_partial_start()"), start.indexOf("\ntrap cleanup_partial_start EXIT"));
  assert.ok(cleanup.includes("autosave.pid"));
  assert.ok(cleanup.includes("cloud_browser_process_matches"));
  assert.ok(cleanup.includes("autosave_starttime"));
  assert.ok(cleanup.includes("chrome_starttime"));
  assert.ok(cleanup.includes('kill -TERM "$autosave_pid"'));
  assert.ok(cleanup.includes('kill -TERM -- "-$chrome_pid"'));
  assert.ok(cleanup.includes('kill -KILL -- "-$chrome_pid"'));
  assert.ok(cleanup.indexOf('kill -TERM "$autosave_pid"') < cleanup.indexOf('kill -TERM -- "-$chrome_pid"'));
  assert.ok(cleanup.indexOf('kill -KILL -- "-$chrome_pid"') < cleanup.indexOf("cloud-browser-session.mjs save"));
  assert.ok(cleanup.includes("cloud-browser-session.mjs save"));
  assert.ok(cleanup.indexOf("cloud-browser-session.mjs save") < cleanup.indexOf('rm -rf "$STATE_DIR/chrome-profile"'));
  assert.ok(cleanup.includes("cloud_browser_export_session_env"));
});

test("shutdown refuses to snapshot until autosave and the complete Chrome process group have exited", () => {
  const autosaveStop = stop.indexOf('echo "Autosave helper did not stop; refusing to race a final profile save."');
  const chromeStop = stop.indexOf('echo "Chrome process group remains or its recorded PID identity changed; refusing to signal a potentially reused PGID or snapshot a live profile."');
  const finalSave = stop.indexOf("cloud-browser-session.mjs save");
  assert.ok(stop.includes("for attempt in {1..10}"));
  assert.ok(stop.includes("for attempt in {1..15}"));
  assert.ok(stop.indexOf('wait "$autosave_pid"') > stop.indexOf('kill -KILL "$autosave_pid"'));
  assert.ok(stop.indexOf('wait "$chrome_pid"') > stop.indexOf('kill -KILL -- "-$chrome_pid"'));
  assert.ok(autosaveStop > stop.indexOf('kill -KILL "$autosave_pid"'));
  assert.ok(chromeStop > stop.indexOf('kill -KILL -- "-$chrome_pid"'));
  assert.ok(autosaveStop < finalSave);
  assert.ok(chromeStop < finalSave);
});

test("startup failure waits for autosave and Chrome to exit before attempting encrypted recovery", () => {
  const cleanup = start.slice(start.indexOf("cleanup_partial_start()"), start.indexOf("\ntrap cleanup_partial_start EXIT"));
  const autosaveKill = cleanup.indexOf('kill -KILL "$autosave_pid"');
  const chromeKill = cleanup.indexOf('kill -KILL -- "-$chrome_pid"');
  const autosaveWait = cleanup.indexOf('for attempt in {1..10}', autosaveKill);
  const chromeWait = cleanup.indexOf('for attempt in {1..10}', chromeKill);
  const snapshot = cleanup.indexOf("cloud-browser-session.mjs save");
  assert.ok(autosaveWait > autosaveKill);
  assert.ok(chromeWait > chromeKill);
  assert.ok(cleanup.indexOf('wait "$autosave_pid"') > autosaveKill);
  assert.ok(cleanup.indexOf('wait "$chrome_pid"') > chromeKill);
  assert.ok(snapshot > chromeWait);
  assert.ok(cleanup.includes("local -a cleanup_pids=()"));
  assert.ok(cleanup.includes('kill -TERM "$cleanup_pid"'));
  assert.ok(cleanup.includes('kill -KILL "$cleanup_pid"'));
  assert.ok(cleanup.includes('wait "$cleanup_pid"'));
  assert.ok(cleanup.indexOf('kill -TERM "$cleanup_pid"') < cleanup.indexOf("cloud-browser-session.mjs save"));
  assert.ok(cleanup.indexOf('kill -KILL "$cleanup_pid"') < cleanup.indexOf("cloud-browser-session.mjs save"));
  assert.ok(cleanup.indexOf('wait "$cleanup_pid"') < cleanup.indexOf("cloud-browser-session.mjs save"));
  assert.ok(cleanup.includes("local can_snapshot=true"));
  assert.ok(cleanup.includes('if [[ "$can_snapshot" == "true"'));
  assert.ok(cleanup.indexOf("can_snapshot=false") < snapshot);
  assert.ok(cleanup.includes("leaving it private and refusing snapshot or deletion"));
  assert.ok(cleanup.includes('if [[ "$can_snapshot" == "true" ]]; then'));
  assert.ok(cleanup.includes('Retaining process identity records because a desktop process may still be active.'));
  assert.ok(cleanup.indexOf('if [[ "$can_snapshot" == "true" ]]; then') < cleanup.indexOf('rm -f "$STATE_DIR/pids"'));
});

test("desktop startup and shutdown never signal a PID without its recorded start time", () => {
  assert.ok(start.includes('source scripts/cloud-browser-process-identity.sh'));
  assert.ok(stop.includes('source scripts/cloud-browser-process-identity.sh'));
  assert.ok(start.includes('cat "$record_file" >> "$STATE_DIR/pids"'));
  assert.ok(start.includes('cloud_browser_record_process_identity "$CHROME_PID" "$STATE_DIR/chrome.pid"'));
  assert.ok(start.includes("CHROME_IDENTITY_UNCERTAIN=true"));
  assert.ok(start.includes("CHROME_IDENTITY_UNCERTAIN=false"));
  assert.ok(start.includes('cloud_browser_record_process_identity "$AUTOSAVE_PID" "$STATE_DIR/autosave.pid" 8 0.25'));
  assert.ok(start.includes('cloud_browser_record_process_identity "$pid" "$record_file" 8 0.25'));
  assert.ok(start.includes("cloud_browser_reap_if_exited()"));
  assert.ok(start.includes('[[ -z "$state" || "$state" == "Z" || "$state" == "X" || "$state" == "x" ]]'));
  assert.ok(start.includes('cloud_browser_reap_if_exited "$CHROME_PID" || true'));
  assert.ok(start.includes('cloud_browser_reap_if_exited "$AUTOSAVE_PID" || true'));
  assert.ok(start.includes('"${PROCESS_IDENTITY_UNCERTAIN:-false}" == "true"'));
  assert.ok(stop.includes('while read -r pid starttime extra'));
  assert.ok(stop.includes('cloud_browser_process_matches "$pid" "$starttime"'));
  assert.ok(stop.includes("Autosave PID identity is missing or stale while that PID is alive; refusing to snapshot."));
});

test("legacy PID-only state never authorizes a signal or final session snapshot", () => {
  assert.ok(start.includes("Legacy PID-only desktop state still references a live process; refusing startup"));
  assert.ok(stop.includes("Legacy or malformed desktop PID record still references a live process; refusing shutdown snapshot"));
  assert.ok(stop.includes("Autosave PID identity is missing or stale while that PID is alive; refusing to snapshot."));
  assert.ok(stop.includes("recorded PID identity changed"));
});
