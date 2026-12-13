import test from "node:test";
import assert from "node:assert/strict";
import { runProviderDiagnosticProbe } from "../supabase/functions/assistant-jobs-worker/provider-diagnostic-probe.mjs";

test("provider diagnostics makes exactly one request when a connectivity test is requested", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    testProvider: true,
    providerReady: true,
    modelClient: {
      async complete() {
        calls += 1;
        return { ok: true, content: "OK" };
      }
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.providerConnectivity, "connected");
  assert.equal(result.nativeProviderConnectivity, "not_tested");
  assert.equal(result.nativeProviderHttpStatus, null);
});

test("provider diagnostics does not call the model when testing is not requested", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    providerReady: true,
    modelClient: { async complete() { calls += 1; return { ok: true }; } }
  });
  assert.equal(calls, 0);
  assert.equal(result.providerConnectivity, "not_tested");
});

test("provider diagnostics does not call an unavailable provider", async () => {
  let calls = 0;
  const result = await runProviderDiagnosticProbe({
    testProvider: true,
    providerReady: false,
    modelClient: { async complete() { calls += 1; return { ok: true }; } }
  });
  assert.equal(calls, 0);
  assert.equal(result.providerConnectivity, "not_ready");
});
