import test from "node:test";
import assert from "node:assert/strict";
import { generateLocalImage, readLocalImageOutput, resolveLocalImageRuntimeConfig } from "../lib/creative-engine/comfyui-runtime.mjs";

const env = {
  CREATIVE_LOCAL_IMAGE_URL: "http://127.0.0.1:8188",
  CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON: JSON.stringify({ "6": { inputs: { text: "replace me" } } }),
  CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID: "6",
  CREATIVE_LOCAL_IMAGE_PROMPT_INPUT: "text",
  CREATIVE_LOCAL_IMAGE_TIMEOUT_MS: "10000"
};

test("ComfyUI image runtime accepts only loopback and a valid configured workflow", () => {
  assert.equal(resolveLocalImageRuntimeConfig(env).ready, true);
  assert.equal(resolveLocalImageRuntimeConfig({ ...env, CREATIVE_LOCAL_IMAGE_URL: "https://example.com" }).reason, "image_runtime_must_be_loopback_only");
  assert.equal(resolveLocalImageRuntimeConfig({ ...env, CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON: "not-json" }).reason, "invalid_image_workflow_json");
  assert.equal(resolveLocalImageRuntimeConfig({ ...env, CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID: "missing" }).reason, "image_prompt_node_not_found");
});

test("submits a cloned workflow and returns only safe image output references", async () => {
  const config = resolveLocalImageRuntimeConfig(env);
  const calls = [];
  const result = await generateLocalImage({ prompt: "A red apple on a white table" }, {
    config,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "12345678-abcd-1234-abcd-1234567890ab" }), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({
        "12345678-abcd-1234-abcd-1234567890ab": {
          status: { status_str: "success" },
          outputs: { "9": { images: [{ filename: "image.png", subfolder: "", type: "output" }, { filename: "../secret", subfolder: "", type: "output" }] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_required");
  assert.equal(result.outputs.length, 1);
  assert.equal(result.outputs[0].filename, "image.png");
  assert.equal(JSON.parse(calls[0].init.body).prompt["6"].inputs.text, "A red apple on a white table");
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(config.workflow["6"].inputs.text, "replace me");
});

test("rejects invalid and path-traversing output references", async () => {
  const config = resolveLocalImageRuntimeConfig(env);
  const invalid = await readLocalImageOutput({ filename: "../private.png", type: "output" }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "invalid_image_output_reference");
  const backslash = await readLocalImageOutput({ filename: "image.png", subfolder: "..\\\\private", type: "output" }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(backslash.ok, false);
  assert.equal(backslash.reason, "invalid_image_output_reference");
  const malformed = await readLocalImageOutput({ filename: "image.png", subfolder: 42 }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.reason, "invalid_image_output_reference");
});

test("reads bounded image bytes only from the local ComfyUI view endpoint", async () => {
  const config = resolveLocalImageRuntimeConfig(env);
  let requested;
  const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
  const result = await readLocalImageOutput({ filename: "image.png", subfolder: "", type: "output" }, {
    config,
    fetchImpl: async url => {
      requested = String(url);
      return new Response(png, { status: 200, headers: { "content-type": "image/png" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.byteLength, 12);
  assert.match(requested, /^http:\/\/127\.0\.0\.1:8188\/view/);
  const spoofed = await readLocalImageOutput({ filename: "image.png", subfolder: "", type: "output" }, {
    config, fetchImpl: async () => new Response("not png", { status: 200, headers: { "content-type": "image/png" } })
  });
  assert.equal(spoofed.ok, false);
  assert.equal(spoofed.reason, "local_image_output_size_or_signature_invalid");
});
