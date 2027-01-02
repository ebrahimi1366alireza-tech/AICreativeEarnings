import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, symlink, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signBrowserBridgeRequest } from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";
import { configureRelayServerLimits, createBrowserRelayHandler, createGracefulRelayShutdown, createPersistentNonceStore } from "../browser-agent/self-hosted-relay-server.mjs";

const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
const jobId = "39ff2a4a-5852-4a95-8313-984014098dd7";
const commandId = "39ff2a4a-5852-4a95-8313-984014098dd8";
const secret = "relay-server-test-secret-at-least-thirty-two-bytes";
const now = 1_800_000_000_000;
const allowedHosts = ["example.com"];

async function makeRequest(overrides = {}, nonce = "0123456789abcdef0123456789abcdef") {
  const body = JSON.stringify({
    protocolVersion: 1, commandId, ownerId, jobId, action: "navigate",
    url: "https://example.com/public", goal: "Read public content", readOnly: true,
    expiresAt: new Date(now + 60_000).toISOString(), ...overrides
  });
  const headers = await signBrowserBridgeRequest({
    secret, method: "POST", path: "/v1/execute", ownerId, body,
    timestamp: now, nonce
  });
  return new Request("https://relay.example.net/v1/execute", {
    method: "POST", headers, body
  });
}

test("Relay HTTP server applies bounded headers, request, keep-alive and connection limits", () => {
  const server = {};
  assert.equal(configureRelayServerLimits(server), server);
  assert.equal(server.headersTimeout, 15_000);
  assert.equal(server.requestTimeout, 30_000);
  assert.equal(server.keepAliveTimeout, 5_000);
  assert.equal(server.maxRequestsPerSocket, 100);
  assert.equal(server.maxConnections, 64);
  assert.throws(() => configureRelayServerLimits(null), /http_server_invalid/);
});

test("nonce store atomically consumes a nonce and survives store recreation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-nonces-"));
  try {
    const storeA = createPersistentNonceStore(directory, () => now);
    const storeB = createPersistentNonceStore(directory, () => now);
    assert.equal(await storeA(ownerId, "0123456789abcdef0123456789abcdef", now + 60_000), true);
    assert.equal(await storeB(ownerId, "0123456789abcdef0123456789abcdef", now + 60_000), false);
    const files = await (await import("node:fs/promises")).readdir(directory);
    assert.equal(files.length, 1);
    assert.match(await readFile(join(directory, files[0]), "utf8"), /1800000060000/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("relay authenticates owner, signature, body and replay before invoking browser", async () => {
  const consumed = new Set();
  let browserCalls = 0;
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now,
    browserRunner: async command => {
      browserCalls++;
      assert.equal(command.readOnly, true);
      assert.equal(command.goal, "Read public content");
      return { ok: true, readOnly: true, content: "Public text", finalUrl: command.url, title: "Example", steps: 1, runId: jobId };
    }
  });
  const request = await makeRequest();
  const response = await handler(request);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).content, "Public text");
  const replay = await handler(await makeRequest());
  assert.equal(replay.status, 401);
  assert.equal(browserCalls, 1);
});

test("relay returns an explicit reauthentication-required response for expired saved sessions", async () => {
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async () => true, now: () => now,
    browserRunner: async () => { throw new Error("browser_session_expired_reauthentication_required"); }
  });
  const response = await handler(await makeRequest({}, "expiredsession012345678901234567890"));
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    ok: false,
    reason: "browser_session_expired_reauthentication_required",
    reauthenticationRequired: true
  });
});

test("relay rejects unauthorized owners, stale requests, unapproved actions and host escapes", async () => {
  let calls = 0;
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async () => true, now: () => now,
    browserRunner: async () => { calls++; throw new Error("must not run"); }
  });
  const otherOwner = await makeRequest();
  const headers = new Headers(otherOwner.headers);
  headers.set("x-browser-bridge-owner", jobId);
  assert.equal((await handler(new Request("https://relay.example.net/v1/execute", { method: "POST", headers, body: await otherOwner.text() }))).status, 403);
  assert.equal((await handler(await makeRequest({ action: "submit" }))).status, 400);
  assert.equal((await handler(await makeRequest({ readOnly: false }))).status, 400);
  assert.equal((await handler(await makeRequest({ url: "https://evil.example" }))).status, 400);
  assert.equal(calls, 0);
});

test("relay caps concurrent browser work and returns 429 instead of launching excess browsers", async () => {
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async () => true, now: () => now,
    browserRunner: async command => {
      calls += 1;
      await gate;
      return { ok: true, readOnly: true, content: "Public text", finalUrl: command.url, title: "Example", steps: 1, runId: jobId };
    }
  });
  const requests = await Promise.all([
    makeRequest({}, "nonce00000000000000000000000000001"),
    makeRequest({}, "nonce00000000000000000000000000002"),
    makeRequest({}, "nonce00000000000000000000000000003")
  ]);
  try {
    const first = handler(requests[0]);
    const second = handler(requests[1]);
    // Wait until both requests have entered the browser runner before testing
    // the third request; otherwise async HMAC verification can reorder entry.
    while (calls < 2) await new Promise(resolve => setImmediate(resolve));
    const third = await handler(requests[2]);
    assert.equal(third.status, 429);
    assert.equal((await third.json()).reason, "browser_operation_capacity_reached");
    assert.equal(calls, 2);
    release();
    const responses = await Promise.all([first, second]);
    assert.deepEqual(responses.map(response => response.status), [200, 200]);
  } finally {
    release();
  }
});

test("relay refuses methods and unknown routes", async () => {
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async () => true, browserRunner: async () => { throw new Error("must not run"); }
  });
  assert.equal((await handler(new Request("https://relay.example.net/v1/execute", { method: "GET" }))).status, 405);
  assert.equal((await handler(new Request("https://relay.example.net/other", { method: "POST", body: "{}" }))).status, 404);
});


test("relay default runner is wired and handler can initialize without an injected browser", async () => {
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async () => true, now: () => now
  });
  const response = await handler(new Request("https://relay.example.net/v1/execute", { method: "GET" }));
  assert.equal(response.status, 405);
});


test("nonce store rejects symlinked storage roots and enforces private directory mode", async () => {
  const parent = await mkdtemp(join(tmpdir(), "browser-relay-nonce-root-"));
  const actual = join(parent, "actual");
  const linked = join(parent, "linked");
  try {
    const store = createPersistentNonceStore(actual, () => now);
    assert.equal(await store(ownerId, "abcdef0123456789abcdef0123456789", now + 60_000), true);
    assert.equal((await stat(actual)).mode & 0o777, 0o700);
    await symlink(actual, linked, "dir");
    const unsafe = createPersistentNonceStore(linked, () => now);
    await assert.rejects(() => unsafe(ownerId, "abcdef0123456789abcdef0123456790", now + 60_000), /unsafe_nonce_directory/);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});


test("relay refuses cross-owner claim and revoke without consuming another owner's grant", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-grants-owner-"));
  const otherOwner = "39ff2a4a-5852-4a95-8313-984014098dd9";
  const consumed = new Set();
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId, otherOwner], allowedHosts, grantStoreDir: directory,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now
  });
  async function signed(owner, path, body, nonce) {
    const raw = JSON.stringify(body);
    const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId: owner, body: raw, timestamp: now, nonce });
    return handler(new Request("https://relay.example.net" + path, { method: "POST", headers, body: raw }));
  }
  try {
    const created = await signed(ownerId, "/v1/session/onboarding/grants", {
      protocolVersion: 1, action: "create_grant", ownerId, provider: "instagram", accountId: "main", ttlMs: 300000
    }, "crosscreate0123456789012345678901");
    const token = (await created.json()).grant.token;
    const claim = await signed(otherOwner, "/v1/session/onboarding/claim", {
      protocolVersion: 1, action: "claim_grant", ownerId: otherOwner, token
    }, "crossclaim01234567890123456789012");
    assert.equal(claim.status, 401);
    assert.equal((await claim.json()).reason, "grant_owner_mismatch");
    const revoke = await signed(otherOwner, "/v1/session/onboarding/revoke", {
      protocolVersion: 1, action: "revoke_grant", ownerId: otherOwner, token
    }, "crossrevoke0123456789012345678901");
    assert.equal(revoke.status, 200);
    assert.equal((await revoke.json()).revoked, false);
    const ownerClaim = await signed(ownerId, "/v1/session/onboarding/claim", {
      protocolVersion: 1, action: "claim_grant", ownerId, token
    }, "ownclaim012345678901234567890123");
    assert.equal(ownerClaim.status, 200);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("relay creates, claims once, and revokes owner-bound onboarding grants", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-grants-"));
  const consumed = new Set();
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, grantStoreDir: directory,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now,
    browserRunner: async () => { throw new Error("grant routes must not launch browser"); }
  });
  async function signed(path, body, nonce) {
    const raw = JSON.stringify(body);
    const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId, body: raw, timestamp: now, nonce });
    return handler(new Request("https://relay.example.net" + path, { method: "POST", headers, body: raw }));
  }
  try {
    const created = await signed("/v1/session/onboarding/grants", {
      protocolVersion: 1, action: "create_grant", ownerId, provider: "instagram", accountId: "main", ttlMs: 300000
    }, "grantcreate01234567890123456789012");
    assert.equal(created.status, 201);
    const response = await created.json();
    assert.equal(response.ok, true);
    const token = response.grant.token;
    assert.equal(typeof token, "string");
    assert.equal(response.grant.provider, "instagram");
    const claimed = await signed("/v1/session/onboarding/claim", {
      protocolVersion: 1, action: "claim_grant", ownerId, token
    }, "grantclaim01234567890123456789012");
    assert.equal(claimed.status, 200);
    assert.deepEqual((await claimed.json()).grant, {
      ownerId, provider: "instagram", accountId: "main", expiresAt: now + 300000
    });
    const replay = await signed("/v1/session/onboarding/claim", {
      protocolVersion: 1, action: "claim_grant", ownerId, token
    }, "grantreplay01234567890123456789012");
    assert.equal(replay.status, 401);
    const revoked = await signed("/v1/session/onboarding/revoke", {
      protocolVersion: 1, action: "revoke_grant", ownerId, token
    }, "grantrevoke01234567890123456789012");
    assert.equal(revoked.status, 200);
    assert.equal((await revoked.json()).revoked, true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("relay applies the default grant lifetime when ttlMs is omitted", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-grants-default-"));
  const consumed = new Set();
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, grantStoreDir: directory,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now
  });
  const path = "/v1/session/onboarding/grants";
  const body = JSON.stringify({ protocolVersion: 1, action: "create_grant", ownerId, provider: "instagram", accountId: "main" });
  const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId, body, timestamp: now, nonce: "grantdefault0123456789012345678901" });
  try {
    const response = await handler(new Request("https://relay.example.net" + path, { method: "POST", headers, body }));
    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.grant.expiresAt, now + 300_000);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("relay exposes a signed health endpoint without invoking the browser", async () => {
  const consumed = new Set();
  let browserCalls = 0;
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key);
      return true;
    },
    now: () => now,
    browserRunner: async () => { browserCalls++; throw new Error("health check must not launch browser"); }
  });
  const body = JSON.stringify({ protocolVersion: 1, action: "health_check", ownerId });
  const headers = await signBrowserBridgeRequest({
    secret, method: "POST", path: "/v1/health", ownerId, body,
    timestamp: now, nonce: "abcdef0123456789abcdef0123456789"
  });
  const response = await handler(new Request("https://relay.example.net/v1/health", { method: "POST", headers, body }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, status: "healthy", protocolVersion: 1 });
  assert.equal(browserCalls, 0);
});


test("relay starts an owner-bound interactive session from a one-time grant and proxies bounded controls", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-interactive-"));
  const consumed = new Set();
  const screenshot = { mimeType: "image/jpeg", imageBase64: Buffer.alloc(256, 4).toString("base64"), capturedAt: now };
  const calls = [];
  const interactiveBrowserManager = {
    async start(input) {
      calls.push(["start", input]);
      return { sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", ticket: "T".repeat(43), provider: input.provider, accountId: input.accountId, expiresAt: now + 600_000, restored: false, screenshot };
    },
    async screenshot(input) { calls.push(["screenshot", input]); return { screenshot, expiresAt: now + 600_000 }; },
    async input(input) { calls.push(["input", input]); return screenshot; },
    async finish(input) { calls.push(["finish", input]); return { saved: true, provider: "instagram", accountId: "main" }; }
  };
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, grantStoreDir: directory,
    interactiveBrowserManager,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now,
    browserRunner: async () => { throw new Error("interactive routes must not invoke job runner"); }
  });
  async function signed(path, body, nonce) {
    const raw = JSON.stringify(body);
    const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId, body: raw, timestamp: now, nonce });
    return handler(new Request("https://relay.example.net" + path, { method: "POST", headers, body: raw }));
  }
  try {
    const created = await signed("/v1/session/onboarding/grants", {
      protocolVersion: 1, action: "create_grant", ownerId, provider: "instagram", accountId: "main", ttlMs: 300_000
    }, "interactive-grant-create-00000001");
    assert.equal(created.status, 201);
    const token = (await created.json()).grant.token;

    const started = await signed("/v1/session/onboarding/start", {
      protocolVersion: 1, action: "start_session", ownerId, token
    }, "interactive-session-start-000000001");
    assert.equal(started.status, 200);
    const session = (await started.json()).session;
    assert.equal(session.provider, "instagram");
    assert.equal(session.screenshot.mimeType, "image/jpeg");
    assert.equal(calls[0][0], "start");
    assert.deepEqual(calls[0][1], { ownerId, provider: "instagram", accountId: "main" });

    const screenshotResponse = await signed("/v1/session/onboarding/screenshot", {
      protocolVersion: 1, action: "capture_screenshot", ownerId, sessionId: session.sessionId, ticket: session.ticket
    }, "interactive-screenshot-0000000001");
    assert.equal(screenshotResponse.status, 200);
    const screenshotPayload = await screenshotResponse.json();
    assert.equal(screenshotPayload.screenshot.imageBase64, screenshot.imageBase64);
    assert.equal(screenshotPayload.expiresAt, now + 600_000);

    const inputResponse = await signed("/v1/session/onboarding/input", {
      protocolVersion: 1, action: "perform_input", ownerId, sessionId: session.sessionId, ticket: session.ticket,
      inputAction: "type", text: "manual-login-secret"
    }, "interactive-input-00000000000001");
    assert.equal(inputResponse.status, 200);
    assert.equal(calls[2][1].text, "manual-login-secret");

    const invalidInput = await signed("/v1/session/onboarding/input", {
      protocolVersion: 1, action: "perform_input", ownerId, sessionId: session.sessionId, ticket: session.ticket,
      inputAction: "evaluate", script: "document.cookie"
    }, "interactive-input-invalid-00000001");
    assert.equal(invalidInput.status, 400);

    const finished = await signed("/v1/session/onboarding/finish", {
      protocolVersion: 1, action: "finish_session", ownerId, sessionId: session.sessionId, ticket: session.ticket
    }, "interactive-session-finish-0000001");
    assert.equal(finished.status, 200);
    assert.equal((await finished.json()).result.saved, true);
    assert.equal(calls.at(-1)[0], "finish");

    const replay = await signed("/v1/session/onboarding/start", {
      protocolVersion: 1, action: "start_session", ownerId, token
    }, "interactive-session-replay-000000001");
    assert.equal(replay.status, 401);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});


test("Relay keeps accepting requests until interactive and Worker encrypted checkpoints are flushed", async () => {
  let closeAttempts = 0;
  let flushAttempts = 0;
  let listenerClosed = false;
  const exits = [];
  const shutdown = createGracefulRelayShutdown({
    server: {
      close(callback) {
        listenerClosed = true;
        callback();
      }
    },
    interactiveBrowserManager: {
      async closeAll() {
        closeAttempts += 1;
      }
    },
    browserRunner: {
      async flushPendingCheckpoints() {
        flushAttempts += 1;
        if (flushAttempts === 1) throw new Error("synthetic_worker_checkpoint_failure");
        return { flushed: true };
      }
    },
    exit: code => exits.push(code),
    retryDelayMs: 0,
    sleep: async () => {
      assert.equal(listenerClosed, false, "Relay must remain available during checkpoint retry");
    }
  });

  await shutdown();
  assert.equal(closeAttempts, 2, "interactive profiles are closed again on retry");
  assert.equal(flushAttempts, 2, "pending Worker checkpoints are retried before listener close");
  assert.equal(listenerClosed, true);
  assert.deepEqual(exits, [0]);
});


test("Relay reports encrypted session persistence failures as retryable service errors", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-save-failure-"));
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, grantStoreDir: directory,
    consumeNonce: async () => true,
    interactiveBrowserManager: {
      async finish() { throw new Error("synthetic_encrypted_save_failure"); }
    },
    now: () => now
  });
  const path = "/v1/session/onboarding/finish";
  const body = JSON.stringify({
    protocolVersion: 1, action: "finish_session", ownerId,
    sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", ticket: "T".repeat(43)
  });
  const headers = await signBrowserBridgeRequest({
    secret, method: "POST", path, ownerId, body,
    timestamp: now, nonce: "savefailure0000000000000000000001"
  });
  try {
    const response = await handler(new Request("https://relay.example.net" + path, {
      method: "POST", headers, body
    }));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      ok: false, reason: "session_onboarding_operation_failed"
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("Relay capacity rejection does not consume a one-time onboarding grant", async () => {
  const directory = await mkdtemp(join(tmpdir(), "browser-relay-capacity-grant-"));
  const consumed = new Set();
  let starts = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const interactiveBrowserManager = {
    async start(input) {
      starts += 1;
      if (starts <= 2) await gate;
      return { sessionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", ticket: "R".repeat(43), provider: input.provider, accountId: input.accountId, expiresAt: now + 600_000, restored: false };
    }
  };
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, grantStoreDir: directory,
    interactiveBrowserManager,
    consumeNonce: async (owner, nonce) => {
      const key = owner + ":" + nonce;
      if (consumed.has(key)) return false;
      consumed.add(key); return true;
    },
    now: () => now
  });
  let sequence = 0;
  async function signed(path, body) {
    const raw = JSON.stringify(body);
    const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId, body: raw, timestamp: now, nonce: "capacity-grant-nonce-" + String(++sequence).padStart(16, "0") });
    return handler(new Request("https://relay.example.net" + path, { method: "POST", headers, body: raw }));
  }
  try {
    const grants = [];
    for (let i = 0; i < 3; i++) {
      const response = await signed("/v1/session/onboarding/grants", {
        protocolVersion: 1, action: "create_grant", ownerId, provider: "instagram", accountId: "capacity-" + i, ttlMs: 300_000
      });
      assert.equal(response.status, 201);
      grants.push((await response.json()).grant.token);
    }

    const start = token => signed("/v1/session/onboarding/start", {
      protocolVersion: 1, action: "start_session", ownerId, token
    });

    const first = start(grants[0]);
    const second = start(grants[1]);
    while (starts < 2) await new Promise(resolve => setImmediate(resolve));

    const rejected = await signed("/v1/session/onboarding/start", {
      protocolVersion: 1, action: "start_session", ownerId, token: grants[2]
    });
    assert.equal(rejected.status, 429);
    assert.equal((await rejected.json()).reason, "browser_operation_capacity_reached");
    assert.equal(starts, 2);

    release();
    const admitted = await start(grants[2]);
    assert.equal(admitted.status, 200);
    assert.equal(starts, 3);
    assert.equal((await first).status, 200);
    assert.equal((await second).status, 200);
  } finally {
    release();
    await rm(directory, { recursive: true, force: true });
  }
});


test("Relay exposes owner-authenticated account session revocation", async () => {
  const consumed = new Set();
  const revoked = [];
  const interactiveBrowserManager = { async revoke(input) { revoked.push(input); return { revoked: true }; } };
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds: [ownerId], allowedHosts, interactiveBrowserManager,
    consumeNonce: async (owner, nonce) => { const key = owner + ":" + nonce; if (consumed.has(key)) return false; consumed.add(key); return true; },
    now: () => now
  });
  const body = JSON.stringify({ protocolVersion: 1, action: "revoke_session", ownerId, provider: "instagram", accountId: "main" });
  const headers = await signBrowserBridgeRequest({ secret, method: "POST", path: "/v1/session/revoke", ownerId, body, timestamp: now, nonce: "sessionrevoke0123456789012345678901" });
  const response = await handler(new Request("https://relay.example.net/v1/session/revoke", { method: "POST", headers, body }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, revoked: true });
  assert.deepEqual(revoked, [{ ownerId, provider: "instagram", accountId: "main" }]);
});
