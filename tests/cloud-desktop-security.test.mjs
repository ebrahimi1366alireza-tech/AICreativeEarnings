import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

test("Cloud Shell prints its authenticated Web Preview URL when WEB_HOST is present", () => {
  assert.ok(start.includes('if [[ -n "${WEB_HOST:-}" ]]'));
  assert.ok(start.includes('https://${WEB_PORT}-${WEB_HOST}'));
});

test("VNC uses a high-entropy temporary password and protected local credential file", () => {
  assert.match(start, /openssl rand -base64 24 \| tr -dc/);
  assert.match(start, /VNC authentication uses only the first 8 characters/);
  assert.match(start, /chmod 600 "\$STATE_DIR\/vnc-password"/);
  assert.match(start, /chmod 600 "\$STATE_DIR\/x11vnc\.pass"/);
  assert.match(start, /-rfbauth "\$STATE_DIR\/x11vnc\.pass"/);
  assert.doesNotMatch(start, /-nopw|\-passwd\s+password/i);
});

test("desktop browser profile and VNC credentials are temporary and removed on stop", () => {
  assert.match(start, /mktemp -d "\$STATE_DIR\/chrome-profile/);
  assert.match(start, /DISPLAY="\$DISPLAY_NUM" google-chrome/);
  assert.match(stop, /rm -f "\$STATE_DIR\/pids" "\$STATE_DIR\/x11vnc\.pass" "\$STATE_DIR\/vnc-password"/);
  assert.match(stop, /rm -rf "\$STATE_DIR"\/chrome-profile\.\*/);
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
