import test from "node:test";
import assert from "node:assert/strict";
import { runProviderDiagnosticProbe } from "../supabase/functions/assistant-jobs-worker/provider-diagnostic-probe.mjs";

test("provider diagnostics makes one non-generative model-catalog request when requested", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    testProvider: true,
    providerReady: true,
    modelClient: {
      async verifyConnection() {
        calls += 1;
        return { ok: true, status: 200, modelAvailable: true };
      },
      async complete() {
        throw new Error("diagnostics must never submit a generation request");
      }
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.providerConnectivity, "connected");
  assert.equal(result.providerHttpStatus, 200);
  assert.equal(result.nativeProviderConnectivity, "not_tested");
  assert.equal(result.nativeProviderHttpStatus, null);
});

test("provider diagnostics does not call the provider when testing is not requested", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    providerReady: true,
    modelClient: { async verifyConnection() { calls += 1; return { ok: true }; } }
  });
  assert.equal(calls, 0);
  assert.equal(result.providerConnectivity, "not_tested");
});

test("provider diagnostics does not call an unavailable provider", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    testProvider: true,
    providerReady: false,
    modelClient: { async verifyConnection() { calls += 1; return { ok: true }; } }
  });
  assert.equal(calls, 0);
  assert.equal(result.providerConnectivity, "not_ready");
});

test("provider diagnostics reports missing verification support without falling back to a generation call", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    testProvider: true,
    providerReady: true,
    modelClient: { async complete() { calls += 1; return { ok: true }; } }
  });
  assert.equal(calls, 0);
  assert.equal(result.providerConnectivity, "verification_unavailable");
});
