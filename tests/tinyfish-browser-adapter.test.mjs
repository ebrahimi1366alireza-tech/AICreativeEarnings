import test from "node:test";
import assert from "node:assert/strict";
import { createTinyFishBrowserClient } from "../supabase/functions/assistant-jobs-worker/tinyfish-browser-adapter.mjs";

const env = (values) => ({ get: (key) => values[key] || "" });
const enabledEnv = () => env({ TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true", TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true" });
const approved = {
  url: "https://example.com/public",
  goal: "Read the public page title and summarize the visible public information.",
  allowExternalProcessing: true,
  browserAutomationApproved: true,
  meteredBrowserUsageApproved: true,
  budgetApproved: true,
  readOnly: true
};

function sseResponse(events) {
  const body = events.map(event => "data: " + JSON.stringify(event) + "\n\n").join("");
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

test("browser automation is disconnected when no API key is configured", async () => {
  const client = createTinyFishBrowserClient(env({}));
  assert.equal(client.configured, false);
  assert.equal((await client.runReadOnly(approved)).reason, client.status === "free_tier_unavailable" ? "tinyfish_browser_is_metered_and_not_allowed_by_free_only_policy" : "tinyfish_browser_not_authorized");
});

test("Hobby confirmation alone never enables metered browser automation under the free-only policy", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(env({
    TINYFISH_API_KEY: "test-key",
    TINYFISH_ENABLED: "true",
    TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => { calls += 1; } });
  const result = await client.runReadOnly(approved);
  assert.equal(client.configured, false);
  assert.equal(result.status, "free_tier_unavailable");
  assert.equal(result.reason, "tinyfish_browser_is_metered_and_not_allowed_by_free_only_policy");
  assert.equal(calls, 0);
});

test("browser automation requires server-side enablement and Hobby-tier confirmation flags", async () => {
  for (const values of [
    { TINYFISH_API_KEY: "test-key" },
    { TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true" },
    { TINYFISH_API_KEY: "test-key", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true" }
  ]) {
    const client = createTinyFishBrowserClient(env(values));
    assert.equal(client.configured, false);
    assert.equal((await client.runReadOnly(approved)).reason, "tinyfish_browser_not_authorized");
  }
});

test("browser automation requires explicit per-job consent and metered-usage approval", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  const result = await client.runReadOnly({ ...approved, meteredBrowserUsageApproved: false });
  assert.equal(result.status, "consent_required");
  assert.equal(calls, 0);
});



test("saved TinyFish profile is used only after separate per-job approval and server enablement", async () => {
  let requestBody;
  const client = createTinyFishBrowserClient(env({
    TINYFISH_API_KEY: "test-key",
    TINYFISH_ENABLED: "true",
    TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true", TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
    TINYFISH_PROFILE_REUSE_ENABLED: "true",
    TINYFISH_PROFILE_ID: "prof_testProfile123"
  }), {
    fetchImpl: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return sseResponse([
        { type: "STARTED", run_id: "profile-run" },
        { type: "COMPLETE", run_id: "profile-run", status: "COMPLETED", result: { title: "Private dashboard" } }
      ]);
    }
  });
  const result = await client.runReadOnly({ ...approved, browserProfileUseApproved: true });
  assert.equal(result.ok, true);
  assert.equal(requestBody.use_profile, true);
  assert.equal(requestBody.profile_id, "prof_testProfile123");
  assert.equal(requestBody.use_vault, false);
});

test("saved TinyFish default profile can be used without exposing or requiring its profile id", async () => {
  let requestBody;
  const client = createTinyFishBrowserClient(env({
    TINYFISH_API_KEY: "test-key",
    TINYFISH_ENABLED: "true",
    TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true", TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
    TINYFISH_PROFILE_REUSE_ENABLED: "true"
  }), {
    fetchImpl: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return sseResponse([
        { type: "STARTED", run_id: "default-profile-run" },
        { type: "COMPLETE", run_id: "default-profile-run", status: "COMPLETED", result: { title: "Private dashboard" } }
      ]);
    }
  });
  const result = await client.runReadOnly({ ...approved, browserProfileUseApproved: true });
  assert.equal(result.ok, true);
  assert.equal(requestBody.use_profile, true);
  assert.equal("profile_id" in requestBody, false);
});

test("saved TinyFish profile use fails closed unless both server and per-job approvals are present", async () => {
  let calls = 0;
  const disabled = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => { calls += 1; return sseResponse([]); }
  });
  const denied = await disabled.runReadOnly({ ...approved, browserProfileUseApproved: true });
  assert.equal(denied.status, "profile_reuse_not_configured");
  assert.equal(calls, 0);

  const enabled = createTinyFishBrowserClient(env({
    TINYFISH_API_KEY: "test-key",
    TINYFISH_ENABLED: "true",
    TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true", TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
    TINYFISH_PROFILE_REUSE_ENABLED: "true"
  }), {
    fetchImpl: async () => { calls += 1; return sseResponse([
      { type: "STARTED", run_id: "no-profile-approval" },
      { type: "COMPLETE", run_id: "no-profile-approval", status: "COMPLETED", result: { title: "Public page" } }
    ]); }
  });
  const noApproval = await enabled.runReadOnly(approved);
  assert.equal(noApproval.ok, true);
  assert.equal(calls, 1);
});

test("saved TinyFish profile id must match the provider profile identifier format", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(env({
    TINYFISH_API_KEY: "test-key",
    TINYFISH_ENABLED: "true",
    TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true", TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
    TINYFISH_PROFILE_REUSE_ENABLED: "true",
    TINYFISH_PROFILE_ID: "not-a-profile-id"
  }), { fetchImpl: async () => { calls += 1; return sseResponse([]); } });
  const result = await client.runReadOnly({ ...approved, browserProfileUseApproved: true });
  assert.equal(result.status, "profile_reuse_not_configured");
  assert.equal(calls, 0);
});

test("browser automation requires every browser and budget approval", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  for (const field of ["allowExternalProcessing", "browserAutomationApproved", "budgetApproved", "readOnly"]) {
    const result = await client.runReadOnly({ ...approved, [field]: false });
    assert.equal(result.status, "consent_required", field);
  }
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


test("browser automation rejects URLs with credential-like query parameters", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  for (const url of [
    "https://example.com/public?access_token=secret",
    "https://example.com/public?api_key=secret",
    "https://example.com/public?session_id=secret",
    "https://example.com/public?token=secret",
    "https://example.com/public?key=secret"
  ]) {
    assert.equal((await client.runReadOnly({ ...approved, url })).status, "invalid_input");
  }
  assert.equal(calls, 0);
});

test("browser automation redacts obvious personal and secret values from the external goal", async () => {
  let requestBody;
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return sseResponse([
        { type: "STARTED", run_id: "redacted-goal-run" },
        { type: "COMPLETE", run_id: "redacted-goal-run", status: "COMPLETED", result: { ok: true } }
      ]);
    }
  });
  const goal = "Read this public page. Contact me at person@example.com or +1 415 555 0198. password: do-not-send-this";
  const result = await client.runReadOnly({ ...approved, goal });
  assert.equal(result.ok, true);
  assert.equal(requestBody.goal.includes("person@example.com"), false);
  assert.equal(requestBody.goal.includes("415 555 0198"), false);
  assert.equal(requestBody.goal.includes("do-not-send-this"), false);
  assert.match(requestBody.goal, /\[email omitted\]/);
  assert.match(requestBody.goal, /\[phone omitted\]/);
  assert.match(requestBody.goal, /\[sensitive detail omitted\]/);
});

test("browser automation blocks sign-in, submissions, payments and identity actions", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), { fetchImpl: async () => { calls += 1; } });
  for (const goal of ["Log in and inspect my dashboard", "Submit this application", "Pay the invoice", "Complete KYC verification", "Download a private file", "Delete my account"]) {
    const result = await client.runReadOnly({ ...approved, goal });
    assert.equal(result.status, "human_approval_required");
  }
  assert.equal(calls, 0);
});

test("browser automation uses SSE, publishes a validated live preview, and clears it after completion", async () => {
  let request;
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async (url, init) => {
      request = { url: String(url), init };
      return sseResponse([
        { type: "STARTED", run_id: "test-run" },
        { type: "STREAMING_URL", run_id: "test-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
        { type: "PROGRESS", run_id: "test-run", purpose: "Reading public page" },
        { type: "COMPLETE", run_id: "test-run", status: "COMPLETED", num_of_steps: 2, result: { title: "Public page", text: "Visible content" } }
      ]);
    }
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, true);
  assert.equal(result.result.title, "Public page");
  assert.equal(result.runId, "test-run");
  assert.equal(result.steps, 2);
  assert.equal("streamingUrl" in result, false);
  assert.equal(request.url, "https://agent.tinyfish.ai/v1/automation/run-sse");
  assert.equal(request.init.headers.Accept, "text/event-stream");
  const body = JSON.parse(request.init.body);
  assert.equal(body.browser_profile, "lite");
  assert.equal(body.use_profile, false);
  assert.equal(body.use_vault, false);
  assert.equal("agent_config" in body, false);
  assert.equal(request.init.headers["X-API-Key"], "test-key");
  assert.deepEqual(previews.map(item => item.url), [
    "https://tf-test.fra0-tinyfish.unikraft.app/stream/0",
    null
  ]);
  assert.equal(previews[0].runId, "test-run");
});

test("browser automation rejects untrusted streaming hosts and custom ports without exposing them", async () => {
  for (const streamingUrl of [
    "https://evil.example/stream",
    "https://tf-test.fra0-tinyfish.unikraft.app:8443/stream/0"
  ]) {
    const client = createTinyFishBrowserClient(enabledEnv(), {
      fetchImpl: async () => sseResponse([
        { type: "STARTED", run_id: "bad-run" },
        { type: "STREAMING_URL", run_id: "bad-run", streaming_url: streamingUrl },
        { type: "COMPLETE", run_id: "bad-run", status: "COMPLETED", result: { title: "Should not be accepted" } }
      ])
    });
    const result = await client.runReadOnly(approved);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "tinyfish_streaming_url_rejected");
  }
});

test("browser automation handles SSE events split across network chunks", async () => {
  const events = [
    { type: "STARTED", run_id: "chunked-run" },
    { type: "COMPLETE", run_id: "chunked-run", status: "COMPLETED", result: { title: "Chunked result" } }
  ];
  const encoded = new TextEncoder().encode(events.map(event => "data: " + JSON.stringify(event) + "\r\n\r\n").join(""));
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoded.slice(0, 17));
      controller.enqueue(encoded.slice(17, 53));
      controller.enqueue(encoded.slice(53));
      controller.close();
    }
  });
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } })
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, true);
  assert.equal(result.result.title, "Chunked result");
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

test("browser automation clears a published preview when the run fails", async () => {
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "failed-run" },
      { type: "STREAMING_URL", run_id: "failed-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
      { type: "COMPLETE", run_id: "failed-run", status: "FAILED", result: null }
    ])
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, false);
  assert.equal(result.status, "run_failed");
  assert.deepEqual(previews.map(item => item.url), [
    "https://tf-test.fra0-tinyfish.unikraft.app/stream/0",
    null
  ]);
});

test("browser automation rejects preview events that switch run ids and clears the preview", async () => {
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "first-run" },
      { type: "STREAMING_URL", run_id: "first-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
      { type: "PROGRESS", run_id: "different-run", purpose: "Unexpected run id" },
      { type: "COMPLETE", run_id: "first-run", status: "COMPLETED", result: { ok: true } }
    ])
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_run_id_mismatch");
  assert.deepEqual(previews.map(item => item.url), [
    "https://tf-test.fra0-tinyfish.unikraft.app/stream/0",
    null
  ]);
});

test("browser automation rejects a streaming URL without a preceding run id", async () => {
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STREAMING_URL", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
      { type: "COMPLETE", run_id: "late-run", status: "COMPLETED", result: { ok: true } }
    ])
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_streaming_url_rejected");
  assert.deepEqual(previews, []);
});


test("browser automation requires STARTED before accepting a streaming URL or completion", async () => {
  for (const events of [
    [
      { type: "STREAMING_URL", run_id: "unstarted-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
      { type: "COMPLETE", run_id: "unstarted-run", status: "COMPLETED", result: { ok: true } }
    ],
    [
      { type: "COMPLETE", run_id: "unstarted-run", status: "COMPLETED", result: { ok: true } }
    ]
  ]) {
    const previews = [];
    const client = createTinyFishBrowserClient(enabledEnv(), {
      fetchImpl: async () => sseResponse(events)
    });
    const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "tinyfish_run_id_mismatch");
    assert.deepEqual(previews, []);
  }
});

test("browser automation rejects duplicate STARTED events even when the run id is unchanged", async () => {
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "duplicate-start" },
      { type: "STARTED", run_id: "duplicate-start" },
      { type: "COMPLETE", run_id: "duplicate-start", status: "COMPLETED", result: { ok: true } }
    ])
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_run_id_mismatch");
});

test("browser automation rejects a streaming URL without its STARTED run id", async () => {
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "bound-run" },
      { type: "STREAMING_URL", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" },
      { type: "COMPLETE", run_id: "bound-run", status: "COMPLETED", result: { ok: true } }
    ])
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_streaming_url_rejected");
  assert.deepEqual(previews, []);
});

test("browser automation rejects completion without its STARTED run id", async () => {
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "bound-run" },
      { type: "COMPLETE", status: "COMPLETED", result: { ok: true } }
    ])
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_run_id_mismatch");
});

test("browser automation requires global TinyFish enablement and free-tier confirmation", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(env({ TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true" }), {
    fetchImpl: async () => { calls += 1; return sseResponse([]); }
  });
  assert.equal(client.configured, false);
  assert.equal(client.status, "authorization_required");
  const result = await client.runReadOnly(approved);
  assert.equal(result.reason, "tinyfish_browser_not_authorized");
  assert.equal(calls, 0);
});

test("browser automation clears a partially published preview and cancels the SSE reader when checkpoint publishing fails", async () => {
  const previews = [];
  let cancelled = 0;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode([
        { type: "STARTED", run_id: "callback-failure-run" },
        { type: "STREAMING_URL", run_id: "callback-failure-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" }
      ].map(event => "data: " + JSON.stringify(event) + "\n\n").join("")));
    },
    cancel() { cancelled += 1; }
  });
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } })
  });
  const result = await client.runReadOnly({
    ...approved,
    onStreamingUrl: async value => {
      previews.push(value);
      if (value.url) throw new Error("checkpoint write failed");
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "request_failed");
  assert.deepEqual(previews.map(item => item.url), [
    "https://tf-test.fra0-tinyfish.unikraft.app/stream/0",
    null
  ]);
  assert.equal(cancelled, 1);
});


test("browser automation cancels a run when the SSE stream ends without COMPLETE", async () => {
  const calls = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      if (calls.length === 1) return sseResponse([{ type: "STARTED", run_id: "abandoned-run" }]);
      return new Response(JSON.stringify({ status: "CANCELLED" }), { status: 200 });
    }
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, false);
  assert.equal(result.status, "run_not_completed");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://agent.tinyfish.ai/v1/runs/abandoned-run/cancel");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.headers["X-API-Key"], "test-key");
});

test("browser automation does not cancel a completed TinyFish run", async () => {
  let calls = 0;
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => {
      calls += 1;
      return sseResponse([
        { type: "STARTED", run_id: "completed-run" },
        { type: "COMPLETE", run_id: "completed-run", status: "COMPLETED", result: { ok: true } }
      ]);
    }
  });
  const result = await client.runReadOnly(approved);
  assert.equal(result.ok, true);
  assert.equal(calls, 1);
});

test("browser automation rejects events after COMPLETE and never republishes a preview", async () => {
  const previews = [];
  const client = createTinyFishBrowserClient(enabledEnv(), {
    fetchImpl: async () => sseResponse([
      { type: "STARTED", run_id: "terminal-run" },
      { type: "COMPLETE", run_id: "terminal-run", status: "COMPLETED", result: { ok: true } },
      { type: "STREAMING_URL", run_id: "terminal-run", streaming_url: "https://tf-test.fra0-tinyfish.unikraft.app/stream/0" }
    ])
  });
  const result = await client.runReadOnly({ ...approved, onStreamingUrl: async value => previews.push(value) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "tinyfish_run_id_mismatch");
  assert.deepEqual(previews, []);
});

