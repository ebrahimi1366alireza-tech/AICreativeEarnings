import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const start = readFileSync(new URL("../scripts/start-cloud-desktop.sh", import.meta.url), "utf8");
const stop = readFileSync(new URL("../scripts/stop-cloud-desktop.sh", import.meta.url), "utf8");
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
  assert.match(stop, /pid.*=~.*\^\[0-9\]\+\$/);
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


test("the session encryption key is removed from the launcher environment before Chrome starts", () => {
  const unexport = start.indexOf("export -n CLOUD_BROWSER_SESSION_KEY");
  const chrome = start.indexOf("setsid google-chrome");
  assert.ok(unexport >= 0 && chrome > unexport);
  assert.ok(start.includes('CLOUD_BROWSER_SESSION_KEY="$SESSION_KEY"'));
  assert.ok(stop.indexOf("export -n CLOUD_BROWSER_SESSION_KEY") < stop.indexOf("kill -TERM"));
});
