import test from "node:test";
import assert from "node:assert/strict";
import { createTinyFishBrowserClient } from "../supabase/functions/assistant-jobs-worker/tinyfish-browser-adapter.mjs";

const env = (values) => ({ get: (key) => values[key] || "" });
const enabledEnv = () => env({
  TINYFISH_API_KEY: "test-key",
  TINYFISH_BROWSER_ENABLED: "true",
  TINYFISH_BROWSER_USAGE_AUTHORIZED: "true"
});
const approved = {
  url: "https://example.com/public",
  goal: "Read the public page title and summarize the visible public information.",
  allowExternalProcessing: true,
  browserAutomationApproved: true,
  meteredBrowserUsageApproved: true,
  budgetApproved: true,
  readOnly: true
};

test("browser automation is disabled without deployment-level usage authorization", async () => {
  const client = createTinyFishBrowserClient(env({ TINYFISH_API_KEY: "test-key", TINYFISH_BROWSER_ENABLED: "true" }));
  assert.equal(client.configured, false);
  assert.equal((await client.runReadOnly(approved)).reason, "tinyfish_browser_not_authorized");
});

test("browser automation requires explicit per-job consent and metered-usage approval", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  const result = await client.runReadOnly({ ...approved, meteredBrowserUsageApproved: false });
  assert.equal(result.status, "consent_required");
  assert.equal(calls, 0);
});

test("browser automation rejects non-HTTPS URLs and credential-bearing URLs", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  assert.equal((await client.runReadOnly({ ...approved, url: "http://example.com" })).status, "invalid_input");
  assert.equal((await client.runReadOnly({ ...approved, url: "https://user:pass@example.com" })).status, "invalid_input");
  assert.equal((await client.runReadOnly({ ...approved, url: "https://127.0.0.1/admin" })).status, "invalid_input");
  assert.equal((await client.runReadOnly({ ...approved, url: "https://metadata.google.internal/" })).status, "invalid_input");
  assert.equal(calls, 0);
});

test("browser automation blocks sign-in, submissions, payments and identity actions", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  for (const goal of ["Log in and inspect my dashboard", "Submit this application", "Pay the invoice", "Complete KYC verification"]) {
    const result = await client.runReadOnly({ ...approved, goal });
    assert.equal(result.status, "human_approval_required");
  }
  assert.equal(calls, 0);
});

test("browser automation uses only lite public browsing, never profiles or vault", async () => {
  let request;
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async (url, init) => {
      request = { url: String(url), init };
      return new Response(JSON.stringify({
        run_id: "test-run",
        status: "COMPLETED",
        num_of_steps: 2,
        result: { title: "Public page", text: "Visible content" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, true);
  assert.equal(result.result.title, "Public page");
  assert.equal(request.url, "https://agent.tinyfish.ai/v1/automation/run");
  const body = JSON.parse(request.init.body);
  assert.equal(body.browser_profile, "lite");
  assert.equal(body.use_profile, false);
  assert.equal(body.use_vault, false);
  assert.equal(body.agent_config.max_duration_seconds, 60);
  assert.equal(request.init.headers["X-API-Key"], "test-key");
});

test("browser automation maps insufficient balance without retrying", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => { calls += 1; return new Response("{}", { status: 402 }); }
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.status, "wallet_payment_required");
  assert.equal(calls, 1);
});
