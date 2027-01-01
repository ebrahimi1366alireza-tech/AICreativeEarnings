import assert from "node:assert/strict";
import https from "node:https";
import { randomUUID } from "node:crypto";
import { signBrowserBridgeRequest } from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";

const ownerId = process.env.RELAY_SMOKE_OWNER_ID || "";
const secret = process.env.RELAY_SMOKE_SECRET || "";
const endpoint = new URL(process.env.RELAY_SMOKE_URL || "https://127.0.0.1:8443/v1/execute");
const targetUrl = process.env.RELAY_SMOKE_TARGET_URL || "https://example.com/";
const targetHost = new URL(targetUrl).hostname.toLowerCase();
assert.match(ownerId, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, "owner UUID must be explicit");
assert.ok(secret.length >= 32, "relay test secret must be at least 32 characters");
assert.equal(endpoint.protocol, "https:", "relay smoke test requires HTTPS");

function postSigned(body, headers) {
  return new Promise((resolve, reject) => {
    const request = https.request(endpoint, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json", accept: "application/json" },
      // The CI relay uses a throwaway self-signed certificate. This exception
      // is scoped to this localhost-only smoke test and never enters app code.
      rejectUnauthorized: false,
      timeout: 35_000
    }, response => {
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > 128 * 1024) {
          request.destroy(new Error("relay_smoke_response_too_large"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        let payload;
        try { payload = JSON.parse(raw); } catch { return reject(new Error("relay_smoke_invalid_json")); }
        if (response.statusCode !== 200) return reject(new Error("relay_smoke_http_" + response.statusCode + ":" + String(payload.reason || "unknown")));
        resolve(payload);
      });
    });
    request.on("timeout", () => request.destroy(new Error("relay_smoke_timeout")));
    request.on("error", reject);
    request.end(body);
  });
}

async function runOnce() {
  const now = Date.now();
  const body = JSON.stringify({
    protocolVersion: 1,
    commandId: randomUUID(),
    ownerId,
    jobId: randomUUID(),
    action: "navigate",
    url: targetUrl,
    goal: "CI smoke test: read the public example page",
    readOnly: true,
    browserProfileUseApproved: true,
    sessionProvider: "chrome",
    sessionAccountId: "ci-smoke",
    expiresAt: new Date(now + 120_000).toISOString()
  });
  const headers = await signBrowserBridgeRequest({
    secret, method: "POST", path: endpoint.pathname, ownerId, body, timestamp: now
  });
  return postSigned(body, headers);
}

const first = await runOnce();
assert.equal(first.ok, true, "first live browser navigation must succeed");
assert.equal(first.readOnly, true, "browser must remain read-only");
assert.equal(new URL(first.finalUrl).hostname.toLowerCase(), targetHost, "final host must remain allowlisted");
assert.match(first.content || "", /domain is for use in documentation examples/i, "real Chromium must return the public documentation page text");
assert.equal(first.sessionPersisted, true, "first run must persist an encrypted browser profile");
if (process.env.RELAY_SMOKE_EXPECT_RESTORED_FIRST === "true") {
  assert.equal(first.sessionRestored, true, "first run after relay restart must restore the prior encrypted profile");
} else {
  assert.equal(first.sessionRestored, false, "first run must create a fresh encrypted profile");
}

const second = await runOnce();
assert.equal(second.ok, true, "second live browser navigation must succeed");
assert.equal(second.readOnly, true, "second browser run must remain read-only");
assert.equal(second.sessionRestored, true, "second run must restore the prior encrypted browser profile");
assert.match(second.content || "", /domain is for use in documentation examples/i, "restored browser must still read the public documentation page");

process.stdout.write("Live Chromium relay navigation and encrypted profile restore passed.\n");
