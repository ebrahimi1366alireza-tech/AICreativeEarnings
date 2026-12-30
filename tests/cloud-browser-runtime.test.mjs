import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dockerfile = readFileSync("deploy/cloud-browser/Dockerfile", "utf8");
const compose = readFileSync("deploy/cloud-browser/compose.yml", "utf8");
const runtimePackage = JSON.parse(readFileSync("deploy/cloud-browser/package.json", "utf8"));

test("browser relay container runs as an unprivileged user without a public CDP endpoint", () => {
  assert.match(dockerfile, /USER 10001:10001/);
  assert.match(dockerfile, /EXPOSE 8443/);
  assert.match(dockerfile, /self-hosted-relay-server\.mjs/);
  assert.ok(dockerfile.includes("HEALTHCHECK") && dockerfile.includes("CMD test"));
  assert.doesNotMatch(dockerfile, /CMD-SHELL/);
  assert.match(dockerfile, /python3 tar/);
  assert.ok(dockerfile.includes("ENV HOME=/tmp"));
  assert.doesNotMatch(dockerfile, /remote-debugging-port|CHROME_PROFILE|9222/);
  assert.equal(runtimePackage.dependencies.playwright, "1.65.2");
});

test("relay compose uses read-only root, secret mounts, persistent encrypted state and TLS only", () => {
  assert.match(compose, /restart:\s*unless-stopped/);
  assert.match(compose, /read_only:\s*true/);
  assert.match(compose, /cap_drop:[\s\S]*- ALL/);
  assert.match(compose, /SELF_HOSTED_BROWSER_RELAY_SECRET_FILE:\s*\/run\/secrets\/relay_secret/);
  assert.match(compose, /CLOUD_BROWSER_SESSION_KEY_FILE:\s*\/run\/secrets\/session_key/);
  assert.match(compose, /relay_state:\s*\/var\/lib\/ai-creative-browser/);
  assert.match(compose, /8443:8443/);
  assert.doesNotMatch(compose, /9222|remote-debugging/);
});

test("relay deployment template does not commit secret material", () => {
  const example = readFileSync("deploy/cloud-browser/.env.example", "utf8");
  assert.match(example, /SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS=/);
  assert.match(example, /SELF_HOSTED_BROWSER_RELAY_SECRET_FILE=/);
  assert.match(example, /CLOUD_BROWSER_SESSION_KEY_FILE=/);
  assert.doesNotMatch(example, /[A-Za-z0-9+/]{40,}={0,2}/);
});
