import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantModelClient } from "../supabase/functions/assistant-jobs-worker/ai-model-adapter.mjs";

test("model calls stay disabled unless explicitly enabled", async () => {
  let calls = 0;
  const client = createAssistantModelClient({ apiKey: "secret", model: "test", baseUrl: "https://api.example/v1" }, async () => {
    calls++;
    throw new Error("network should not be called");
  });
  assert.equal(client.status, "disabled");
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(result.skipped, true);
  assert.equal(result.reason, "disabled");
  assert.equal(calls, 0);
});

test("enabled client without all server credentials remains inactive", async () => {
  let calls = 0;
  const client = createAssistantModelClient({ enabled: true, model: "test", baseUrl: "https://api.example/v1" }, async () => {
    calls++;
  });
  assert.equal(client.status, "not_configured");
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(result.reason, "missing_server_configuration");
  assert.equal(calls, 0);
});

test("configured client sends a server-side chat completion request", async () => {
  let captured;
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "server-secret",
    model: "free-model",
    baseUrl: "https://api.example/v1"
  }, async (url, options) => {
    captured = { url: String(url), options };
    return new Response(JSON.stringify({ choices: [{ message: { content: "  تحلیل آماده شد  " } }] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  });
  const result = await client.complete({ system: "You are a reviewer.", user: "Review this brief." });
  assert.equal(result.ok, true);
  assert.equal(result.content, "تحلیل آماده شد");
  assert.equal(captured.url, "https://api.example/v1/chat/completions");
  assert.equal(captured.options.headers.authorization, "Bearer server-secret");
  const body = JSON.parse(captured.options.body);
  assert.equal(body.model, "free-model");
  assert.equal(body.messages.length, 2);
});

test("normalizes a bare public host to HTTPS", async () => {
  let capturedUrl = "";
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "api.example/v1"
  }, async (url) => {
    capturedUrl = String(url);
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200 });
  });
  assert.equal(client.status, "ready");
  assert.equal((await client.complete({ system: "system", user: "user" })).ok, true);
  assert.equal(capturedUrl, "https://api.example/v1/chat/completions");
});

test("does not append chat/completions twice when a full compatible endpoint is supplied", async () => {
  let capturedUrl = "";
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1/chat/completions"
  }, async (url) => {
    capturedUrl = String(url);
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200 });
  });
  assert.equal(client.status, "ready");
  assert.equal((await client.complete({ system: "system", user: "user" })).ok, true);
  assert.equal(capturedUrl, "https://api.example/v1/chat/completions");
});

test("rejects non-HTTPS and private model endpoints without making a request", async () => {
  for (const baseUrl of ["http://api.example/v1", "https://127.0.0.1/v1", "https://localhost/v1"]) {
    let calls = 0;
    const client = createAssistantModelClient({
      enabled: true, apiKey: "secret", model: "test", baseUrl
    }, async () => { calls++; });
    assert.equal(client.status, "not_configured");
    assert.equal((await client.complete({ system: "system", user: "user" })).reason, "invalid_model_endpoint");
    assert.equal(calls, 0);
  }
});

test("provider errors return a safe status without exposing response content", async () => {
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1",
    maxRetries: 0
  }, async () => new Response("sensitive provider response", { status: 429 }));
  const result = await client.complete({ system: "system", user: "user" });
  assert.deepEqual(result, { ok: false, skipped: false, reason: "provider_http_error", status: 429 });
});

test("retries one rate-limited 429 using Retry-After and succeeds", async () => {
  let calls = 0;
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1",
    maxRetries: 1, retryDelayMs: 0
  }, async () => {
    calls += 1;
    if (calls === 1) return new Response("private quota detail", { status: 429, headers: { "retry-after": "0" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "Recovered after rate limit" } }] }), { status: 200 });
  });
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(calls, 2);
  assert.deepEqual(result, { ok: true, content: "Recovered after rate limit", model: "test" });
});


test("retries one transient 503 and succeeds without exposing the error body", async () => {
  let calls = 0;
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1",
    maxRetries: 1, retryDelayMs: 0
  }, async () => {
    calls += 1;
    if (calls === 1) return new Response("private provider detail", { status: 503, headers: { "retry-after": "0" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "Recovered" } }] }), { status: 200 });
  });
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(calls, 2);
  assert.deepEqual(result, { ok: true, content: "Recovered", model: "test" });
});

test("retries one provider timeout and succeeds on the second attempt", async () => {
  let calls = 0;
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1",
    maxRetries: 1, retryDelayMs: 0
  }, async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error("request timed out"), { name: "AbortError" });
    return new Response(JSON.stringify({ choices: [{ message: { content: "Recovered after timeout" } }] }), { status: 200 });
  });
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(calls, 2);
  assert.deepEqual(result, { ok: true, content: "Recovered after timeout", model: "test" });
});

test("caps repeated transient 503 failures at two retries and returns a safe status", async () => {
  let calls = 0;
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "test", baseUrl: "https://api.example/v1",
    maxRetries: 3, retryDelayMs: 0
  }, async () => {
    calls += 1;
    return new Response("private provider detail", { status: 503, headers: { "retry-after": "0" } });
  });
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(calls, 3);
  assert.deepEqual(result, { ok: false, skipped: false, reason: "provider_http_error", status: 503 });
});

test("AI Gateway provider allowlist is sent as a providerOptions extension", async () => {
  let capturedBody;
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "gateway-secret",
    model: "amazon/ergo-1.0",
    baseUrl: "https://ai-gateway.vercel.sh/v1",
    gatewayProviderOnly: ["bedrock", "bedrock", "bad provider"]
  }, async (_url, options) => {
    capturedBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200 });
  });
  const result = await client.complete({ system: "system", user: "probe", maxTokens: 100 });
  assert.equal(result.ok, true);
  assert.deepEqual(capturedBody.providerOptions, { gateway: { only: ["bedrock"] } });
  assert.equal(capturedBody.model, "amazon/ergo-1.0");
  assert.equal(capturedBody.max_tokens, 100);
});


test("honors Retry-After for Gemini-style 429 throttling", async () => {
  let calls = 0;
  const delays = [];
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "gemini-test", baseUrl: "https://api.example/v1",
    maxRetries: 1, sleep: async (ms) => { delays.push(ms); }
  }, async () => {
    calls += 1;
    if (calls === 1) return new Response("quota detail", { status: 429, headers: { "retry-after": "12" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "Recovered" } }] }), { status: 200 });
  });
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.deepEqual(delays, [12_000]);
});

test("caps provider Retry-After delays to avoid unbounded worker stalls", async () => {
  const delays = [];
  const client = createAssistantModelClient({
    enabled: true, apiKey: "server-secret", model: "gemini-test", baseUrl: "https://api.example/v1",
    maxRetries: 1, sleep: async (ms) => { delays.push(ms); }
  }, async () => new Response("quota detail", { status: 429, headers: { "retry-after": "3600" } }));
  const result = await client.complete({ system: "system", user: "user" });
  assert.equal(result.status, 429);
  assert.deepEqual(delays, [30_000]);
});


test("Gemini connection verification uses a non-generative native model catalog request", async () => {
  let captured;
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "server-secret",
    model: "gemini-3.1-flash-lite",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai"
  }, async (url, options) => {
    captured = { url: String(url), options };
    return new Response(JSON.stringify({
      models: [
        { name: "models/gemini-3.1-flash-lite" },
        { name: "models/gemini-3.1-pro" }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  assert.equal(client.connectionVerified, false);
  const result = await client.verifyConnection();
  assert.deepEqual(result, { ok: true, status: 200, modelAvailable: true });
  assert.equal(client.connectionVerified, true);
  assert.equal(captured.url, "https://generativelanguage.googleapis.com/v1beta/models");
  assert.equal(captured.options.method, "GET");
  assert.equal(captured.options.redirect, "error");
  assert.equal(captured.options.headers["x-goog-api-key"], "server-secret");
  assert.equal(captured.options.body, undefined);
});

test("generic OpenAI-compatible provider verification uses GET /models and bearer auth", async () => {
  let captured;
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "server-secret",
    model: "free-model",
    baseUrl: "https://api.example/v1"
  }, async (url, options) => {
    captured = { url: String(url), options };
    return new Response(JSON.stringify({ data: [{ id: "free-model" }] }), { status: 200 });
  });
  const result = await client.verifyConnection();
  assert.equal(result.ok, true);
  assert.equal(client.connectionVerified, true);
  assert.equal(captured.url, "https://api.example/v1/models");
  assert.equal(captured.options.method, "GET");
  assert.equal(captured.options.headers.authorization, "Bearer server-secret");
});

test("provider verification fails closed when the configured model is not listed", async () => {
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "server-secret",
    model: "missing-model",
    baseUrl: "https://api.example/v1"
  }, async () => new Response(JSON.stringify({ data: [{ id: "another-model" }] }), { status: 200 }));
  const result = await client.verifyConnection();
  assert.deepEqual(result, { ok: false, reason: "configured_model_not_listed", status: 200 });
  assert.equal(client.connectionVerified, false);
});

test("provider verification does not submit generation requests or retry catalog failures", async () => {
  let calls = 0;
  const client = createAssistantModelClient({
    enabled: true,
    apiKey: "server-secret",
    model: "free-model",
    baseUrl: "https://api.example/v1",
    maxRetries: 2
  }, async (_url, options) => {
    calls += 1;
    assert.equal(options.method, "GET");
    return new Response("private provider detail", { status: 503 });
  });
  const result = await client.verifyConnection();
  assert.deepEqual(result, { ok: false, reason: "provider_probe_http_error", status: 503 });
  assert.equal(calls, 1);
  assert.equal(client.connectionVerified, false);
});
