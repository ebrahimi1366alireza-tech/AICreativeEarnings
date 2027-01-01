import test from "node:test";
import assert from "node:assert/strict";
import {
  signBrowserBridgeRequest,
  verifyBrowserBridgeRequest,
  validateBrowserBridgeCommand
} from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";

const secret = "test-only-bridge-secret-with-at-least-32-bytes";
const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
const jobId = "39ff2a4a-5852-4a95-8313-984014098dd7";
const commandId = "39ff2a4a-5852-4a95-8313-984014098dd8";
const now = 1_800_000_000_000;
const body = JSON.stringify({ command: "read_page" });

async function signedRequest(overrides = {}) {
  const method = overrides.method || "POST";
  const path = overrides.path || "/functions/v1/browser-bridge/poll";
  const signedBody = overrides.body ?? body;
  const headers = await signBrowserBridgeRequest({
    secret, method, path, ownerId, body: signedBody, timestamp: now,
    nonce: overrides.nonce || "0123456789abcdef0123456789abcdef"
  });
  return { request: { method, path, headers }, body: signedBody };
}

test("bridge request signature verifies and nonce is consumed once", async () => {
  const { request, body: signedBody } = await signedRequest();
  const consumed = new Set();
  const consumeNonce = async (owner, nonce) => {
    const key = owner + ":" + nonce;
    if (consumed.has(key)) return false;
    consumed.add(key);
    return true;
  };
  const result = await verifyBrowserBridgeRequest({
    secret, request, body: signedBody, allowedOwnerId: ownerId, now, consumeNonce
  });
  assert.equal(result.ok, true);
  const replay = await verifyBrowserBridgeRequest({
    secret, request, body: signedBody, allowedOwnerId: ownerId, now, consumeNonce
  });
  assert.deepEqual(replay, { ok: false, reason: "bridge_replay_rejected" });
});

test("bridge rejects altered body, owner, stale timestamp and missing replay storage", async () => {
  const { request } = await signedRequest();
  const consumeNonce = async () => true;
  assert.equal((await verifyBrowserBridgeRequest({
    secret, request, body: "altered", allowedOwnerId: ownerId, now, consumeNonce
  })).reason, "bridge_body_hash_mismatch");
  assert.equal((await verifyBrowserBridgeRequest({
    secret, request, body, allowedOwnerId: jobId, now, consumeNonce
  })).reason, "bridge_identity_rejected");
  assert.equal((await verifyBrowserBridgeRequest({
    secret, request, body, allowedOwnerId: ownerId, now: now + 61_000, consumeNonce
  })).reason, "bridge_timestamp_expired");
  assert.equal((await verifyBrowserBridgeRequest({
    secret, request, body, allowedOwnerId: ownerId, now, 
  })).reason, "bridge_replay_store_required");
});

test("bridge signing refuses weak secrets and unsafe request paths", async () => {
  await assert.rejects(() => signBrowserBridgeRequest({ secret: "short", method: "POST", path: "/poll", ownerId }));
  await assert.rejects(() => signBrowserBridgeRequest({ secret, method: "GET", path: "/poll?token=x", ownerId }));
  await assert.rejects(() => signBrowserBridgeRequest({ secret, method: "DELETE", path: "/poll", ownerId }));
});

test("browser commands allow only short-lived owner-scoped read-only actions", () => {
  const base = {
    commandId, jobId, ownerId, protocolVersion: 1, readOnly: true, goal: "Read public page", action: "navigate",
    url: "https://example.com/task",
    expiresAt: new Date(now + 60_000).toISOString(), browserProfileUseApproved: true,
    sessionProvider: "chrome", sessionAccountId: "social-primary"
  };
  const valid = validateBrowserBridgeCommand(base, { ownerId, allowedHosts: ["example.com"], now });
  assert.equal(valid.ok, true);
  assert.equal(valid.command.url, base.url);
  assert.equal(valid.command.readOnly, true);
  assert.equal(valid.command.goal, "Read public page");
  assert.equal(valid.command.browserProfileUseApproved, true);
  assert.equal(valid.command.sessionProvider, "chrome");
  assert.equal(valid.command.sessionAccountId, "social-primary");
  assert.equal(validateBrowserBridgeCommand({ ...base, url: "http://example.com" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_host_not_allowed");
  assert.equal(validateBrowserBridgeCommand({ ...base, url: "https://evil.example/" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_host_not_allowed");
  assert.equal(validateBrowserBridgeCommand({ ...base, action: "submit_task" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_action_not_allowed");
  assert.equal(validateBrowserBridgeCommand({ ...base, ownerId: jobId }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_owner_mismatch");
  assert.equal(validateBrowserBridgeCommand({ ...base, expiresAt: new Date(now + 6 * 60_000).toISOString() }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_expiry_invalid");
  assert.equal(validateBrowserBridgeCommand({ ...base, sessionAccountId: "../escape" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_session_scope_invalid");
  assert.equal(validateBrowserBridgeCommand({ ...base, browserProfileUseApproved: "yes" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_session_approval_invalid");
  assert.equal(validateBrowserBridgeCommand({ ...base, password: "secret" }, {
    ownerId, allowedHosts: ["example.com"], now
  }).reason, "bridge_command_field_not_allowed");
});

test("read and screenshot commands cannot smuggle navigation URLs", () => {
  for (const action of ["read_page", "screenshot"]) {
    assert.equal(validateBrowserBridgeCommand({
      commandId, jobId, ownerId, action,
      expiresAt: new Date(now + 60_000).toISOString(), url: "https://example.com"
    }, { ownerId, allowedHosts: ["example.com"], now }).reason, "bridge_command_unexpected_url");
  }
});
