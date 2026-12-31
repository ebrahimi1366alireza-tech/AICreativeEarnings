import test from "node:test";
import assert from "node:assert/strict";
import { runCreativeRuntimePreflight } from "../lib/creative-engine/runtime-preflight.mjs";

test("preflight reports unconfigured local runtimes without attempting downloads or network access", async () => {
  let calls = 0;
  const result = await runCreativeRuntimePreflight({
    env: {},
    fetchImpl: async () => { calls += 1; throw new Error("unexpected_fetch"); }
  });
  assert.equal(calls, 0);
  assert.equal(result.status, "configuration_incomplete");
  assert.equal(result.paidProviderUsed, false);
  assert.equal(result.modelDownloadsAttempted, false);
  assert.equal(result.checks.text.status, "not_configured");
  assert.equal(result.checks.image.status, "not_configured");
});

test("preflight verifies the configured Ollama model is installed", async () => {
  const result = await runCreativeRuntimePreflight({
    env: { CREATIVE_LOCAL_TEXT_MODEL: "motor-local-test" },
    fetchImpl: async (url) => {
      assert.equal(String(url), "http://127.0.0.1:11434/api/tags");
      return new Response(JSON.stringify({ models: [{ name: "motor-local-test:latest" }] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
  });
  assert.equal(result.checks.text.status, "ready");
  assert.equal(result.checks.text.configuredModel, "motor-local-test");
});

test("preflight detects a missing configured Ollama model", async () => {
  const result = await runCreativeRuntimePreflight({
    env: { CREATIVE_LOCAL_TEXT_MODEL: "not-installed" },
    fetchImpl: async () => new Response(JSON.stringify({ models: [{ name: "another-model" }] }), {
      status: 200, headers: { "content-type": "application/json" }
    })
  });
  assert.equal(result.checks.text.status, "model_missing");
  assert.equal(result.checks.text.reason, "configured_model_not_installed");
});

test("preflight checks ComfyUI availability and every workflow node type", async () => {
  const workflow = {
    "1": { class_type: "CLIPTextEncode", inputs: { text: "" } },
    "2": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "local-checkpoint.safetensors" } }
  };
  const calls = [];
  const result = await runCreativeRuntimePreflight({
    env: {
      CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON: JSON.stringify(workflow),
      CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID: "1",
      CREATIVE_LOCAL_IMAGE_PROMPT_INPUT: "text"
    },
    fetchImpl: async (url) => {
      const value = String(url);
      calls.push(value);
      if (value.endsWith("/system_stats")) return new Response(JSON.stringify({
        devices: [{ name: "Local GPU", type: "cuda", vram_total: 1000, vram_free: 500 }]
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (value.endsWith("/object_info/CLIPTextEncode")) return new Response(JSON.stringify({
        CLIPTextEncode: { input: { required: { text: ["STRING", {}] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      if (value.endsWith("/object_info/CheckpointLoaderSimple")) return new Response(JSON.stringify({
        CheckpointLoaderSimple: { input: { required: { ckpt_name: [["local-checkpoint.safetensors"], {}] } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
      throw new Error("unexpected_preflight_url");
    }
  });
  assert.equal(result.checks.image.status, "ready");
  assert.equal(result.checks.image.checkedNodeTypeCount, 2);
  assert.equal(result.checks.image.devices[0].name, "Local GPU");
  assert.equal(calls.length, 3);
});

test("preflight reports missing ComfyUI custom nodes without installing them", async () => {
  const workflow = { "1": { class_type: "MissingCustomNode", inputs: { text: "" } } };
  const result = await runCreativeRuntimePreflight({
    env: {
      CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON: JSON.stringify(workflow),
      CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID: "1",
      CREATIVE_LOCAL_IMAGE_PROMPT_INPUT: "text"
    },
    fetchImpl: async (url) => {
      const value = String(url);
      if (value.endsWith("/system_stats")) return new Response(JSON.stringify({ devices: [] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.checks.image.status, "workflow_nodes_missing");
  assert.deepEqual(result.checks.image.missingNodeTypes, ["MissingCustomNode"]);
});


test("preflight identifies workflow model selections missing from installed ComfyUI choices", async () => {
  const workflow = {
    "1": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "missing-checkpoint.safetensors" } }
  };
  const result = await runCreativeRuntimePreflight({
    env: {
      CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON: JSON.stringify(workflow),
      CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID: "1",
      CREATIVE_LOCAL_IMAGE_PROMPT_INPUT: "ckpt_name"
    },
    fetchImpl: async (url) => {
      const value = String(url);
      if (value.endsWith("/system_stats")) return new Response(JSON.stringify({ devices: [] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
      return new Response(JSON.stringify({
        CheckpointLoaderSimple: {
          input: { required: { ckpt_name: [["installed-checkpoint.safetensors"], {}] } }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.checks.image.status, "models_missing");
  assert.deepEqual(result.checks.image.missingModelSelections, [{
    nodeId: "1",
    nodeType: "CheckpointLoaderSimple",
    input: "ckpt_name",
    configuredValue: "missing-checkpoint.safetensors"
  }]);
});


test("preflight enforces the response byte limit while streaming when content-length is absent", async () => {
  let cancelled = false;
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
      controller.enqueue(new Uint8Array(1024 * 1024 + 1));
    },
    cancel() { cancelled = true; }
  });
  const result = await runCreativeRuntimePreflight({
    env: { CREATIVE_LOCAL_TEXT_MODEL: "motor-local-test" },
    fetchImpl: async () => new Response(oversized, { status: 200 })
  });
  assert.equal(result.checks.text.status, "unreachable");
  assert.equal(result.checks.text.reason, "response_too_large");
  assert.equal(cancelled, true);
});

test("preflight rejects malformed JSON from a local runtime", async () => {
  const result = await runCreativeRuntimePreflight({
    env: { CREATIVE_LOCAL_TEXT_MODEL: "motor-local-test" },
    fetchImpl: async () => new Response("{not-json", { status: 200 })
  });
  assert.equal(result.checks.text.status, "unreachable");
  assert.equal(result.checks.text.reason, "invalid_json");
});
