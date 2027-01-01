import test from "node:test";
import assert from "node:assert/strict";
import { generateLocalVideo, readLocalVideoOutput, resolveLocalVideoRuntimeConfig } from "../lib/creative-engine/comfyui-video-runtime.mjs";
import { createCreativeDraft } from "../lib/creative-engine/index.mjs";

const env = {
  CREATIVE_LOCAL_VIDEO_URL: "http://127.0.0.1:8188",
  CREATIVE_LOCAL_VIDEO_WORKFLOW_JSON: JSON.stringify({ "6": { inputs: { text: "replace me" } } }),
  CREATIVE_LOCAL_VIDEO_PROMPT_NODE_ID: "6",
  CREATIVE_LOCAL_VIDEO_PROMPT_INPUT: "text",
  CREATIVE_LOCAL_VIDEO_TIMEOUT_MS: "10000"
};

test("video runtime accepts only loopback and an explicit workflow", () => {
  assert.equal(resolveLocalVideoRuntimeConfig(env).ready, true);
  assert.equal(resolveLocalVideoRuntimeConfig({ ...env, CREATIVE_LOCAL_VIDEO_URL: "https://example.com" }).reason, "video_runtime_must_be_loopback_only");
  assert.equal(resolveLocalVideoRuntimeConfig({ ...env, CREATIVE_LOCAL_VIDEO_WORKFLOW_JSON: "bad-json" }).reason, "invalid_video_workflow_json");
  assert.equal(resolveLocalVideoRuntimeConfig({ ...env, CREATIVE_LOCAL_VIDEO_PROMPT_NODE_ID: "missing" }).reason, "video_prompt_node_not_found");
});

test("submits a cloned workflow and exposes only safe video outputs", async () => {
  const config = resolveLocalVideoRuntimeConfig(env);
  const calls = [];
  const result = await generateLocalVideo({ prompt: "A slow cinematic camera move across a mountain lake" }, {
    config,
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "12345678-abcd-1234-abcd-1234567890ab" }), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({
        "12345678-abcd-1234-abcd-1234567890ab": {
          status: { status_str: "success" },
          outputs: { "9": { videos: [
            { filename: "clip.mp4", subfolder: "", type: "output" },
            { filename: "../private.mp4", subfolder: "", type: "output" },
            { filename: "notes.txt", subfolder: "", type: "output" }
          ] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_required");
  assert.equal(result.outputs.length, 1);
  assert.equal(result.outputs[0].filename, "clip.mp4");
  assert.equal(JSON.parse(calls[0].init.body).prompt["6"].inputs.text, "A slow cinematic camera move across a mountain lake");
  assert.equal(calls[0].init.redirect, "error");
  assert.equal(config.workflow["6"].inputs.text, "replace me");
});

test("reads bounded video bytes only from local ComfyUI and validates signatures", async () => {
  const config = resolveLocalVideoRuntimeConfig(env);
  let requested;
  const mp4 = new Uint8Array(16);
  mp4.set([0,0,0,16,102,116,121,112], 0);
  const result = await readLocalVideoOutput({ filename: "clip.mp4", subfolder: "", type: "output" }, {
    config,
    fetchImpl: async url => {
      requested = String(url);
      return new Response(mp4, { status: 200, headers: { "content-type": "video/mp4" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "video/mp4");
  assert.equal(result.byteLength, 16);
  assert.match(requested, /^http:\/\/127\.0\.0\.1:8188\/view/);

  const invalid = await readLocalVideoOutput({ filename: "../private.mp4", type: "output" }, {
    config, fetchImpl: async () => { throw new Error("must not fetch"); }
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "invalid_video_output_reference");
  const backslash = await readLocalVideoOutput({ filename: "clip.mp4", subfolder: "..\\\\private", type: "output" }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(backslash.ok, false);
  assert.equal(backslash.reason, "invalid_video_output_reference");
  const malformed = await readLocalVideoOutput({ filename: "clip.mp4", subfolder: 42 }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.reason, "invalid_video_output_reference");
});

test("Creative Engine routes video requests to the local video executor", async () => {
  const result = await createCreativeDraft({ capability: "video", prompt: "A short test clip" }, {
    config: resolveLocalVideoRuntimeConfig(env),
    fetchImpl: async url => {
      if (String(url).endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "12345678-abcd-1234-abcd-1234567890ab" }), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({
        "12345678-abcd-1234-abcd-1234567890ab": {
          status: { status_str: "success" },
          outputs: { "9": { videos: [{ filename: "routed.mp4", subfolder: "", type: "output" }] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.outputs[0].filename, "routed.mp4");
});
