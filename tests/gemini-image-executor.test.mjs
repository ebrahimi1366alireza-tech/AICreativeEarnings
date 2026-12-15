test("Gemini image preflight rejects a response for a different model", async () => {
  let posts = 0;
  const executor = createGeminiImageExecutor({ enabled: true, apiKey: "test", model: "gemini-3.1-flash-image" }, async (_url, options) => {
    if (options.method === "POST") posts += 1;
    return new Response(JSON.stringify({ name: "models/some-other-model" }), { status: 200 });
  });
  const result = await executor.verifyConnection();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "image_provider_model_mismatch");
  assert.equal(executor.connectionVerified, false);
  assert.equal(posts, 0);
});

test("Gemini image executor refuses generation until the non-billable model probe succeeds", async () => {
  let posts = 0;
  const executor = createGeminiImageExecutor({ enabled: true, apiKey: "test", model: "gemini-3.1-flash-image" }, async (_url, options) => {
    if (options.method === "POST") posts += 1;
    return new Response(JSON.stringify({ name: "models/gemini-3.1-flash-image" }), { status: 200 });
  });
  assert.equal(executor.connectionVerified, false);
  assert.deepEqual(await executor.generate({ prompt: "test" }), { ok: false, reason: "image_provider_not_verified" });
  assert.equal(posts, 0);
});

test("Gemini image preflight reports authentication/model failures without generating", async () => {
  let posts = 0;
  const executor = createGeminiImageExecutor({ enabled: true, apiKey: "test", model: "gemini-3.1-flash-image" }, async (_url, options) => {
    if (options.method === "POST") posts += 1;
    return new Response(JSON.stringify({ error: "denied" }), { status: 403 });
  });
  const result = await executor.verifyConnection();
  assert.equal(result.ok, false);
  assert.equal(result.status, 403);
  assert.equal(executor.connectionVerified, false);
  assert.equal(posts, 0);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createGeminiImageExecutor } from "../supabase/functions/assistant-jobs-worker/gemini-image-executor.mjs";

const PNG = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);

test("Gemini image executor stays disabled until explicitly configured", async () => {
  const executor = createGeminiImageExecutor({ enabled: false, apiKey: "test", model: "gemini-3.1-flash-image" });
  assert.equal(executor.status, "disabled");
  assert.deepEqual(await executor.generate({ prompt: "test" }), { ok: false, reason: "image_provider_not_ready" });
});

test("Gemini image executor sends image modality request and validates returned bytes", async () => {
  let request;
  const executor = createGeminiImageExecutor({
    enabled: true, apiKey: "test-secret", model: "gemini-3.1-flash-image"
  }, async (url, options) => {
    request = { url, options, body: options.method === "POST" ? JSON.parse(options.body) : null };
    if (options.method === "GET") {
      return new Response(JSON.stringify({ name: "models/gemini-3.1-flash-image" }), { status: 200 });
    }
    return new Response(JSON.stringify({
      output_image: { mime_type: "image/png", data: Buffer.from(PNG).toString("base64") }
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const probe = await executor.verifyConnection();
  assert.equal(probe.ok, true);
  assert.equal(executor.connectionVerified, true);
  const result = await executor.generate({ prompt: "A test poster", aspectRatio: "16:9" });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "image/png");
  assert.deepEqual([...result.bytes], [...PNG]);
  assert.equal(request.options.headers["x-goog-api-key"], "test-secret");
  assert.equal(request.body.response_format.type, "image");
  assert.equal(request.body.response_format.mime_type, "image/png");
  assert.equal(request.body.response_format.aspect_ratio, "16:9");
  assert.equal(request.body.store, false);
  assert.match(request.url, /interactions$/);
});

test("Gemini image executor rejects invalid returned MIME and malformed image bytes", async () => {
  const executor = createGeminiImageExecutor({ enabled: true, apiKey: "test", model: "gemini-3.1-flash-image" }, async (_url, options) =>
    options.method === "GET"
      ? new Response(JSON.stringify({ name: "models/gemini-3.1-flash-image" }), { status: 200 })
      : new Response(JSON.stringify({ output_image: { mime_type: "image/png", data: Buffer.from("not an image at all").toString("base64") } }), { status: 200 })
  );
  await executor.verifyConnection();
  assert.deepEqual(await executor.generate({ prompt: "test" }), {
    ok: false, reason: "image_provider_returned_no_valid_image"
  });
});
