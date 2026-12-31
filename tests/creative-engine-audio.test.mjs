import test from "node:test";
import assert from "node:assert/strict";
import { generateLocalAudio, readLocalAudioOutput, resolveLocalAudioRuntimeConfig } from "../lib/creative-engine/comfyui-audio-runtime.mjs";
import { createCreativeDraft } from "../lib/creative-engine/index.mjs";

const env = {
  CREATIVE_LOCAL_AUDIO_URL: "http://127.0.0.1:8188",
  CREATIVE_LOCAL_AUDIO_WORKFLOW_JSON: JSON.stringify({ "6": { inputs: { text: "replace me" } } }),
  CREATIVE_LOCAL_AUDIO_PROMPT_NODE_ID: "6",
  CREATIVE_LOCAL_AUDIO_PROMPT_INPUT: "text",
  CREATIVE_LOCAL_AUDIO_TIMEOUT_MS: "10000"
};

test("audio runtime accepts only loopback and an explicit workflow", () => {
  assert.equal(resolveLocalAudioRuntimeConfig(env).ready, true);
  assert.equal(resolveLocalAudioRuntimeConfig({ ...env, CREATIVE_LOCAL_AUDIO_URL: "https://example.com" }).reason, "audio_runtime_must_be_loopback_only");
  assert.equal(resolveLocalAudioRuntimeConfig({ ...env, CREATIVE_LOCAL_AUDIO_WORKFLOW_JSON: "bad-json" }).reason, "invalid_audio_workflow_json");
  assert.equal(resolveLocalAudioRuntimeConfig({ ...env, CREATIVE_LOCAL_AUDIO_PROMPT_NODE_ID: "missing" }).reason, "audio_prompt_node_not_found");
});

test("generates a local audio draft and rejects unsafe output references", async () => {
  const config = resolveLocalAudioRuntimeConfig(env);
  let queueInit;
  const result = await generateLocalAudio({ prompt: "A calm instrumental ambient soundscape" }, {
    config,
    fetchImpl: async (url, init) => {
      if (String(url).endsWith("/prompt")) { queueInit = init; return new Response(JSON.stringify({ prompt_id: "12345678-abcd-1234-abcd-1234567890ab" }), { status: 200, headers: { "content-type": "application/json" } }); }
      return new Response(JSON.stringify({
        "12345678-abcd-1234-abcd-1234567890ab": {
          status: { status_str: "success" },
          outputs: { "9": { audio: [
            { filename: "sound.wav", subfolder: "", type: "output" },
            { filename: "../private.wav", subfolder: "", type: "output" }
          ] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_required");
  assert.equal(result.outputs.length, 1);
  assert.equal(result.outputs[0].filename, "sound.wav");
  assert.equal(queueInit.redirect, "error");
});

test("reads local audio bytes only after MIME and signature validation", async () => {
  const config = resolveLocalAudioRuntimeConfig(env);
  const wav = new Uint8Array(16);
  wav.set([82,73,70,70,16,0,0,0,87,65,86,69], 0);
  let requested;
  const result = await readLocalAudioOutput({ filename: "sound.wav", subfolder: "", type: "output" }, {
    config,
    fetchImpl: async url => {
      requested = String(url);
      return new Response(wav, { status: 200, headers: { "content-type": "audio/wav" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "audio/wav");
  assert.equal(result.byteLength, 16);
  assert.match(requested, /^http:\/\/127\.0\.0\.1:8188\/view/);

  const invalid = await readLocalAudioOutput({ filename: "sound.wav", subfolder: 42 }, {
    config, fetchImpl: async () => { throw new Error("must not fetch"); }
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "invalid_audio_output_reference");
});

test("Creative Engine routes audio requests to the local audio executor", async () => {
  const result = await createCreativeDraft({ capability: "audio", prompt: "A short spoken greeting" }, {
    config: resolveLocalAudioRuntimeConfig(env),
    fetchImpl: async url => {
      if (String(url).endsWith("/prompt")) return new Response(JSON.stringify({ prompt_id: "12345678-abcd-1234-abcd-1234567890ab" }), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({
        "12345678-abcd-1234-abcd-1234567890ab": {
          status: { status_str: "success" },
          outputs: { "9": { audio: [{ filename: "routed.wav", subfolder: "", type: "output" }] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.outputs[0].filename, "routed.wav");
});
