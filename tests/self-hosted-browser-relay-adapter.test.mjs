import test from "node:test";
import assert from "node:assert/strict";
import { createSelfHostedBrowserRelayClient } from "../supabase/functions/assistant-jobs-worker/self-hosted-browser-relay-adapter.mjs";

const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
const jobId = "39ff2a4a-5852-4a95-8313-984014098dd7";
const env = new Map([
  ["SELF_HOSTED_BROWSER_RELAY_URL", "https://relay.example.net"],
  ["SELF_HOSTED_BROWSER_RELAY_SECRET", "self-hosted-relay-test-secret-long-enough-32-bytes"],
  ["SELF_HOSTED_BROWSER_ALLOWED_HOSTS", "example.com, docs.example.org, instagram.com, www.instagram.com "]
]);
const approvals = {
  ownerId, jobId, url: "https://example.com/public",
  goal: "Read the public page", readOnly: true, allowExternalProcessing: false,
  browserAutomationApproved: true, budgetApproved: true,
  browserProfileUseApproved: true, sessionProvider: "chrome", sessionAccountId: "social-primary"
};

test("relay stays disabled without complete HTTPS and secret configuration", async () => {
  const client = createSelfHostedBrowserRelayClient(new Map(), async () => { throw new Error("must not fetch"); });
  assert.equal(client.configured, false);
  assert.equal((await client.runReadOnly(approvals)).reason, "self_hosted_browser_relay_not_configured");
});

test("relay signs read-only request and validates response", async () => {
  let sent;
  const client = createSelfHostedBrowserRelayClient(env, async (url, options) => {
    sent = { url: String(url), options };
    return new Response(JSON.stringify({
      ok: true, readOnly: true, content: "Public page text", finalUrl: "https://example.com/public",
      title: "Example", runId: jobId, steps: 2
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const result = await client.runReadOnly(approvals);
  assert.equal(client.configured, true);
  assert.equal(result.ok, true);
  assert.equal(result.result.content, "Public page text");
  assert.equal(sent.url, "https://relay.example.net/v1/execute");
  assert.equal(sent.options.redirect, "error");
  assert.equal(sent.options.headers["x-browser-bridge-signature"].length, 64);
  assert.equal(JSON.parse(sent.options.body).readOnly, true);
  assert.equal(JSON.parse(sent.options.body).browserProfileUseApproved, true);
  assert.equal(JSON.parse(sent.options.body).sessionProvider, "chrome" );
  assert.equal(JSON.parse(sent.options.body).sessionAccountId, "social-primary");
});

test("relay refuses missing browser or zero-cost approval, non-HTTPS, and non-allowlisted targets", async () => {
  let calls = 0;
  const client = createSelfHostedBrowserRelayClient(env, async () => { calls++; throw new Error("must not fetch"); });
  assert.equal((await client.runReadOnly({ ...approvals, budgetApproved: false })).reason, "browser_read_only_approval_required");
  assert.equal((await client.runReadOnly({ ...approvals, browserAutomationApproved: false })).reason, "browser_read_only_approval_required");
  assert.equal((await client.runReadOnly({ ...approvals, url: "http://example.com" })).reason, "browser_target_host_not_allowed");
  assert.equal((await client.runReadOnly({ ...approvals, url: "https://evil.example" })).reason, "browser_target_host_not_allowed");
  assert.equal(calls, 0);
});

test("relay rejects unsafe or oversized results and disallows redirects", async () => {
  const badResults = [
    { ok: true, readOnly: false, content: "Done" },
    { ok: true, readOnly: true, content: "Done", finalUrl: "https://evil.example" },
    { ok: true, readOnly: true, content: "x".repeat(80_001) }
  ];
  for (const payload of badResults) {
    const client = createSelfHostedBrowserRelayClient(env, async () => new Response(JSON.stringify(payload), { status: 200 }));
    assert.equal((await client.runReadOnly(approvals)).ok, false);
  }
  const redirectClient = createSelfHostedBrowserRelayClient(env, async () => new Response("", { status: 302 }));
  assert.equal((await redirectClient.runReadOnly(approvals)).ok, false);
});

test("relay surfaces human action handoff without attempting to solve it", async () => {
  const client = createSelfHostedBrowserRelayClient(env, async () => new Response(JSON.stringify({
    ok: false, status: "human_action_required"
  }), { status: 200 }));
  assert.equal((await client.runReadOnly(approvals)).status, "human_action_required");
});


test("relay adapter requires explicit browser automation and zero-cost approval, not paid metered consent", async () => {
  let calls = 0;
  const client = createSelfHostedBrowserRelayClient(env, async () => { calls++; throw new Error("must not fetch"); });
  const automation = await client.runReadOnly({ ...approvals, browserAutomationApproved: false });
  const budget = await client.runReadOnly({ ...approvals, budgetApproved: false });
  assert.equal(automation.status, "consent_required");
  assert.equal(budget.status, "consent_required");
  assert.equal(calls, 0);
});


test("relay adapter verifies the signed health endpoint before reporting a live connection", async () => {
  let sent;
  const client = createSelfHostedBrowserRelayClient(env, async (url, options) => {
    sent = { url: String(url), options };
    return new Response(JSON.stringify({ ok: true, status: "healthy", protocolVersion: 1 }), { status: 200 });
  });
  assert.equal(client.configured, true);
  assert.equal(client.connectionVerified, false);
  assert.equal(client.status, "configured_unverified");
  const result = await client.verifyConnection(ownerId);
  assert.equal(result.ok, true);
  assert.equal(client.connectionVerified, true);
  assert.equal(client.status, "ready");
  assert.equal(sent.url, "https://relay.example.net/v1/health");
  assert.equal(sent.options.headers["x-browser-bridge-signature"].length, 64);
  assert.deepEqual(JSON.parse(sent.options.body), { protocolVersion: 1, action: "health_check", ownerId });
});

test("relay adapter never marks a failed health check as connected", async () => {
  const client = createSelfHostedBrowserRelayClient(env, async () => new Response("unavailable", { status: 503 }));
  const result = await client.verifyConnection(ownerId);
  assert.equal(result.ok, false);
  assert.equal(client.connectionVerified, false);
  assert.equal(client.status, "configured_unverified");
});


test("Instagram tasks select the Instagram encrypted session scope when no provider is specified", async () => {
  let payload;
  const client = createSelfHostedBrowserRelayClient(env, async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response(JSON.stringify({
      ok: true, readOnly: true, content: "Saved posts page", finalUrl: "https://www.instagram.com/saved/",
      title: "Saved", runId: jobId, steps: 1
    }), { status: 200 });
  });
  const { sessionProvider, ...withoutProvider } = approvals;
  const result = await client.runReadOnly({
    ...withoutProvider,
    url: "https://www.instagram.com/saved/",
    sessionAccountId: "primary"
  });
  assert.equal(result.ok, true);
  assert.equal(payload.sessionProvider, "instagram");
  assert.equal(payload.sessionAccountId, "primary");
});


test("relay health check retries a transient cold-wake response once", async () => {
  let calls = 0;
  const client = createSelfHostedBrowserRelayClient(env, async () => {
    calls++;
    if (calls === 1) return new Response("waking", { status: 503 });
    return new Response(JSON.stringify({ ok: true, status: "healthy", protocolVersion: 1 }), { status: 200 });
  });
  const result = await client.verifyConnection(ownerId);
  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.equal(client.connectionVerified, true);
  assert.equal(client.status, "ready");
});

test("relay health check does not retry a non-transient client error", async () => {
  let calls = 0;
  const client = createSelfHostedBrowserRelayClient(env, async () => {
    calls++;
    return new Response("forbidden", { status: 403 });
  });
  const result = await client.verifyConnection(ownerId);
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
  assert.equal(client.connectionVerified, false);
});
