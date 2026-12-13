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
    request = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [
        { text: "Generated." },
        { inlineData: { mimeType: "image/png", data: Buffer.from(PNG).toString("base64") } }
      ] } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const result = await executor.generate({ prompt: "A test poster", aspectRatio: "16:9" });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "image/png");
  assert.deepEqual([...result.bytes], [...PNG]);
  assert.equal(request.options.headers["x-goog-api-key"], "test-secret");
  assert.equal(request.body.generationConfig.responseModalities.includes("IMAGE"), true);
  assert.equal(request.body.generationConfig.imageConfig.aspectRatio, "16:9");
  assert.match(request.url, /gemini-3\.1-flash-image:generateContent$/);
});

test("Gemini image executor rejects invalid returned MIME and malformed image bytes", async () => {
  const executor = createGeminiImageExecutor({ enabled: true, apiKey: "test", model: "gemini-3.1-flash-image" }, async () =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [
      { inlineData: { mimeType: "image/png", data: Buffer.from("not an image at all").toString("base64") } }
    ] } }] }), { status: 200 })
  );
  assert.deepEqual(await executor.generate({ prompt: "test" }), {
    ok: false, reason: "image_provider_returned_no_valid_image"
  });
});
