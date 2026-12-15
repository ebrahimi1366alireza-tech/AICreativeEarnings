test("image provider connectivity is probed only on explicit non-billable diagnostics request", async () => {
  let probes = 0;
  const base = {
    env: envFrom({
      AI_IMAGE_GENERATION_ENABLED: "true",
      AI_IMAGE_MODEL_API_KEY: "secret",
      AI_IMAGE_MODEL_NAME: "gemini-3.1-flash-image"
    }),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "ready", async verifyConnection() { probes += 1; return { ok: true, status: 200, modelAvailable: true }; } },
    ergoModelClient: { status: "disabled" }
  };
  const untouched = await buildAssistantWorkerDiagnostics(base);
  assert.equal(untouched.imageProviderConnectivity, "not_tested");
  assert.equal(probes, 0);
  const tested = await buildAssistantWorkerDiagnostics({ ...base, requestBody: { testImageProvider: true } });
  assert.equal(tested.imageProviderConnectivity, "model_metadata_available");
  assert.equal(tested.imageProviderHttpStatus, 200);
  assert.equal(probes, 1);
});

import test from "node:test";
import assert from "node:assert/strict";
import { buildAssistantWorkerDiagnostics } from "../supabase/functions/assistant-jobs-worker/assistant-worker-diagnostics.mjs";

const envFrom = (values = {}) => ({ get: (key) => values[key] });

test("diagnostics returns every provider field without making calls by default", async () => {
  let primaryCalls = 0;
  let ergoCalls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom(),
    modelClient: { status: "disabled", async complete() { primaryCalls += 1; return { ok: true }; } },
    imageExecutor: { status: "disabled", async verifyConnection() { throw new Error("must not probe by default"); } },
    ergoModelClient: { status: "disabled", async complete() { ergoCalls += 1; return { ok: true }; } }
  });
  assert.equal(diagnostics.providerConnectivity, "not_tested");
  assert.equal(diagnostics.nativeProviderConnectivity, "not_tested");
  assert.equal(diagnostics.imageProviderReady, false);
  assert.equal(diagnostics.ergoConnectivity, "not_tested");
  assert.equal(primaryCalls, 0);
  assert.equal(ergoCalls, 0);
});

test("primary provider diagnostic makes one non-generative catalog request and no duplicate", async () => {
  let calls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({
      AI_ASSISTANTS_ENABLED: "true",
      AI_MODEL_API_KEY: "secret",
      AI_MODEL_NAME: "gemini-3.1-flash-lite",
      AI_MODEL_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai"
    }),
    modelClient: { status: "ready", async verifyConnection() { calls += 1; return { ok: true, status: 200, modelAvailable: true }; }, async complete() { throw new Error("diagnostics must not generate text"); } },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled", async complete() { throw new Error("must not call"); } },
    requestBody: { testProvider: true }
  });
  assert.equal(calls, 1);
  assert.equal(diagnostics.providerReady, true);
  assert.equal(diagnostics.providerConnectivity, "connected");
  assert.equal(diagnostics.nativeProviderConnectivity, "not_tested");
  assert.equal(diagnostics.nativeProviderHttpStatus, null);
});

test("Ergo diagnostic runs only when explicitly requested and configured", async () => {
  let ergoCalls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({ ERGO_ASSISTANT_ENABLED: "true", ERGO_MODEL_API_KEY: "secret" }),
    modelClient: { status: "disabled", async complete() { throw new Error("must not call"); } },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "ready", async complete() { ergoCalls += 1; return { ok: true, content: "OK" }; } },
    requestBody: { testErgo: true }
  });
  assert.equal(ergoCalls, 1);
  assert.equal(diagnostics.ergoProviderReady, true);
  assert.equal(diagnostics.ergoConnectivity, "connected");
});
