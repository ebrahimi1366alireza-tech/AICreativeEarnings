import test from "node:test";
import assert from "node:assert/strict";
import { createSessionOnboardingRelayClient } from "../lib/self-hosted-browser-relay.mjs";
import { verifyBrowserBridgeRequest } from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";

const ownerId = "a3d5e7f9-1234-4abc-8def-1234567890ab";
const secret = "test-browser-relay-secret-with-more-than-32-bytes";
const env = { SELF_HOSTED_BROWSER_RELAY_URL: "https://relay.example.test:8443", SELF_HOSTED_BROWSER_RELAY_SECRET: secret };

test("session grant client signs owner-bound grant creation and validates the one-time token", async () => {
  let calls = 0;
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    calls++;
    assert.equal(url.toString(), "https://relay.example.test:8443/v1/session/onboarding/grants");
    const body = options.body;
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: "/v1/session/onboarding/grants", headers: new Headers(options.headers) },
      body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    const payload = JSON.parse(body);
    assert.equal(payload.ownerId, ownerId);
    assert.equal(payload.provider, "instagram");
    return new Response(JSON.stringify({ ok: true, grant: {
      token: "A".repeat(43), expiresAt: Date.now() + 300_000, provider: "instagram", accountId: "primary"
    }}), { status: 201, headers: { "content-type": "application/json" } });
  });
  const result = await client.createGrant({ ownerId, provider: "instagram" });
  assert.equal(calls, 1);
  assert.equal(result.ok, true);
  assert.equal(result.grant.token.length, 43);
});

test("session grant client signs revocation and never places the bearer token in the URL", async () => {
  const token = "B".repeat(43);
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    assert.equal(url.pathname, "/v1/session/onboarding/revoke");
    assert.equal(JSON.parse(options.body).token, token);
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: url.pathname, headers: new Headers(options.headers) },
      body: options.body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    return new Response(JSON.stringify({ ok: true, revoked: true }), { status: 200 });
  });
  assert.deepEqual(await client.revokeGrant({ ownerId, token }), { ok: true, revoked: true });
});

test("session grant client refuses insecure or malformed relay configuration", async () => {
  for (const url of ["http://relay.example.test", "https://user:pass@relay.example.test", "https://relay.example.test/path"]) {
    const client = createSessionOnboardingRelayClient({ SELF_HOSTED_BROWSER_RELAY_URL: url, SELF_HOSTED_BROWSER_RELAY_SECRET: secret }, async () => {
      throw new Error("fetch_must_not_run");
    });
    assert.equal(client.configured, false);
    assert.equal((await client.createGrant({ ownerId, provider: "instagram" })).reason, "browser_relay_not_configured");
  }
});

test("session grant client rejects invalid owner, provider and relay response", async () => {
  const client = createSessionOnboardingRelayClient(env, async () => new Response(JSON.stringify({
    ok: true, grant: { token: "not-a-token", expiresAt: Date.now() + 1000, provider: "instagram", accountId: "primary" }
  }), { status: 201 }));
  assert.equal((await client.createGrant({ ownerId: "not-a-uuid", provider: "instagram" })).reason, "browser_owner_invalid");
  assert.equal((await client.createGrant({ ownerId, provider: "../instagram" })).reason, "browser_session_scope_invalid");
  assert.equal((await client.createGrant({ ownerId, provider: "instagram" })).reason, "browser_relay_grant_invalid");
});

test("session grant client claims a one-time token and returns only its owner-bound scope", async () => {
  const token = "C".repeat(43);
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    assert.equal(url.pathname, "/v1/session/onboarding/claim");
    const payload = JSON.parse(options.body);
    assert.equal(payload.token, token);
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: url.pathname, headers: new Headers(options.headers) },
      body: options.body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    return new Response(JSON.stringify({ ok: true, grant: {
      ownerId, provider: "instagram", accountId: "primary", expiresAt: Date.now() + 240_000
    }}), { status: 200 });
  });
  const result = await client.claimGrant({ ownerId, token });
  assert.equal(result.ok, true);
  assert.equal(result.grant.ownerId, ownerId);
  assert.equal(result.grant.provider, "instagram");
  assert.equal(result.grant.accountId, "primary");
});

test("session grant client rejects malformed revoke tokens before network access", async () => {
  const client = createSessionOnboardingRelayClient(env, async () => { throw new Error("fetch_must_not_run"); });
  assert.equal((await client.revokeGrant({ ownerId, token: "bad" })).reason, "browser_session_token_invalid");
});


test("interactive browser relay client signs session start and accepts bounded image responses", async () => {
  const screenshot = { mimeType: "image/jpeg", imageBase64: "A".repeat(12_000), capturedAt: Date.now() };
  const session = {
    sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ticket: "T".repeat(43),
    provider: "instagram",
    accountId: "primary",
    expiresAt: Date.now() + 300_000,
    restored: false,
    screenshot
  };
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    assert.equal(url.pathname, "/v1/session/onboarding/start");
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: url.pathname, headers: new Headers(options.headers) },
      body: options.body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    assert.equal(JSON.parse(options.body).action, "start_session");
    return new Response(JSON.stringify({ ok: true, session }), { status: 200 });
  });
  const result = await client.startSession({ ownerId, token: "G".repeat(43) });
  assert.equal(result.ok, true);
  assert.equal(result.session.ticket, session.ticket);
  assert.equal(result.session.screenshot.imageBase64.length, 12_000);
});

test("interactive browser relay client signs screenshot, input and finish requests", async () => {
  const sessionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const ticket = "T".repeat(43);
  const screenshot = { mimeType: "image/jpeg", imageBase64: "B".repeat(12_000), capturedAt: Date.now() };
  const paths = [];
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    paths.push(url.pathname);
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: url.pathname, headers: new Headers(options.headers) },
      body: options.body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    const payload = JSON.parse(options.body);
    if (url.pathname.endsWith("/screenshot")) {
      assert.equal(payload.action, "capture_screenshot");
      return new Response(JSON.stringify({ ok: true, screenshot, expiresAt: Date.now() + 300_000 }), { status: 200 });
    }
    if (url.pathname.endsWith("/input")) {
      assert.equal(payload.action, "perform_input");
      assert.equal(payload.inputAction, "type");
      return new Response(JSON.stringify({ ok: true, screenshot }), { status: 200 });
    }
    assert.equal(payload.action, "finish_session");
    return new Response(JSON.stringify({ ok: true, result: { saved: true } }), { status: 200 });
  });
  const captured = await client.sessionScreenshot({ ownerId, sessionId, ticket });
  assert.equal(captured.ok, true);
  assert.equal(captured.expiresAt > Date.now(), true);
  assert.equal((await client.sessionInput({ ownerId, sessionId, ticket, action: "type", text: "private" })).ok, true);
  assert.deepEqual(await client.finishSession({ ownerId, sessionId, ticket }), { ok: true, result: { saved: true } });
  assert.deepEqual(paths, [
    "/v1/session/onboarding/screenshot",
    "/v1/session/onboarding/input",
    "/v1/session/onboarding/finish"
  ]);
  assert.equal((await client.sessionInput({ ownerId, sessionId, ticket, action: "evaluate", script: "x" })).reason, "browser_session_input_invalid");
});


test("session client signs owner-scoped account revocation without sending credentials in the URL", async () => {
  const client = createSessionOnboardingRelayClient(env, async (url, options) => {
    assert.equal(url.pathname, "/v1/session/revoke");
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload, {
      protocolVersion: 1, ownerId, action: "revoke_session", provider: "instagram", accountId: "primary"
    });
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: options.method, path: url.pathname, headers: new Headers(options.headers) },
      body: options.body, allowedOwnerId: ownerId, consumeNonce: async () => true
    });
    assert.equal(verified.ok, true);
    return new Response(JSON.stringify({ ok: true, revoked: true }), { status: 200 });
  });
  assert.deepEqual(await client.revokeSession({ ownerId, provider: "instagram" }), { ok: true, revoked: true });
  assert.equal((await client.revokeSession({ ownerId, provider: "../instagram" })).reason, "browser_session_scope_invalid");
});
