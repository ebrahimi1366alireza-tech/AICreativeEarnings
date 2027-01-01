import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dockerfile = readFileSync("deploy/cloud-browser/Dockerfile", "utf8");

test("cloud browser CDP is not exposed on a public interface", () => {
  assert.match(dockerfile, /--remote-debugging-address=127\.0\.0\.1/);
  assert.doesNotMatch(dockerfile, /--remote-debugging-address=0\.0\.0\.0/);
  assert.doesNotMatch(dockerfile, /^EXPOSE\s+9222\s*$/m);
  assert.match(dockerfile, /PLAYWRIGHT_BROWSERS_PATH=[/]ms-playwright/);
  assert.match(dockerfile, /find [/]ms-playwright .* -name chrome/);
});

test("cloud browser keeps a stable profile path for a persistent volume", () => {
  assert.match(dockerfile, /CHROME_PROFILE=\/home\/browser\/profile/);
  assert.match(dockerfile, /--user-data-dir=\\"?\$CHROME_PROFILE/);
  assert.match(dockerfile, /HEALTHCHECK/);
});

const compose = readFileSync("deploy/cloud-browser/always-on.compose.yml", "utf8");

test("cloud browser service restarts and persists its profile without publishing CDP", () => {
  assert.match(compose, /restart:\s*unless-stopped/);
  assert.match(compose, /chrome-profile:\s*\/home\/browser\/profile/);
  assert.doesNotMatch(compose, /^\s*ports:\s*$/m);
});


const relayCompose = readFileSync("deploy/cloud-browser/relay.compose.yml", "utf8");

test("Relay allows time for encrypted session checkpoint retries during shutdown", () => {
  assert.match(relayCompose, /restart:\s*unless-stopped/);
  assert.match(relayCompose, /stop_grace_period:\s*2m/);
  assert.match(relayCompose, /SELF_HOSTED_BROWSER_SESSION_DIR:\s*\/var\/lib\/ai-creative-browser\/sessions/);
});
