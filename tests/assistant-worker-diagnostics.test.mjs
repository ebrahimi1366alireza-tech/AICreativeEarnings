test("TinyFish search/fetch is not called unless an explicit diagnostic is requested", async () => {
  let calls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({ AI_MODEL_FREE_TIER_CONFIRMED: "true" }),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled" },
    tinyFishResearchClient: {
      status: "ready",
      configured: true,
      async searchAndFetch() { calls += 1; return { ok: true, status: "completed", sources: [{ url: "https://docs.tinyfish.ai" }] }; }
    }
  });
  assert.equal(calls, 0);
  assert.equal(diagnostics.tinyFishResearchConnectivity, "not_tested");
  assert.equal(diagnostics.tinyFishResearchTestStatus, "not_tested");
});

test("explicit TinyFish diagnostic performs one bounded Search/Fetch check and reports no page content", async () => {
  let calls = 0;
  let query = "";
  let locale = null;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({ AI_MODEL_FREE_TIER_CONFIRMED: "true" }),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled" },
    tinyFishResearchClient: {
      status: "ready",
      configured: true,
      async searchAndFetch(input, options) {
        calls += 1;
        query = input;
        locale = options;
        return { ok: true, status: "completed", sources: [
          { url: "https://docs.tinyfish.ai", fetchStatus: "fetched" },
          { url: "https://docs.tinyfish.ai/pricing", fetchStatus: "fetch_failed" },
          { url: "https://docs.tinyfish.ai/faq", fetchStatus: "search_snippet_only" }
        ], context: "private page text" };
      }
    },
    requestBody: { testTinyFish: true }
  });
  assert.equal(calls, 1);
  assert.equal(query, "TinyFish Search API documentation");
  assert.deepEqual(locale, { location: "US", language: "en" });
  assert.equal(diagnostics.tinyFishResearchConnectivity, "connected");
  assert.equal(diagnostics.tinyFishResearchTestStatus, "completed");
  assert.equal(diagnostics.tinyFishResearchSourceCount, 3);
  assert.equal(diagnostics.tinyFishResearchFetchedSourceCount, 1);
  assert.equal(diagnostics.tinyFishResearchFetchFailedCount, 1);
  assert.equal(diagnostics.tinyFishResearchSnippetOnlyCount, 1);
  assert.equal(diagnostics.tinyFishResearchContextChars, "private page text".length);
  assert.equal(Object.hasOwn(diagnostics, "tinyFishResearchContext"), false);
});

test("TinyFish diagnostic fails closed when the client is not ready", async () => {
  let calls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom(),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled" },
    tinyFishResearchClient: { status: "authorization_required", configured: false, async searchAndFetch() { calls += 1; } },
    requestBody: { testTinyFish: true }
  });
  assert.equal(calls, 0);
  assert.equal(diagnostics.tinyFishResearchConnectivity, "not_ready");
  assert.equal(diagnostics.tinyFishResearchTestStatus, "not_ready");
});

test("image provider connectivity is probed only on explicit non-billable diagnostics request", async () => {
  let probes = 0;
  const base = {
    env: envFrom({
      AI_IMAGE_GENERATION_ENABLED: "true",
      AI_IMAGE_MODEL_API_KEY: "secret",
      AI_IMAGE_MODEL_NAME: "gemini-3.1-flash-image",
      AI_IMAGE_FREE_TIER_CONFIRMED: "true"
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
import { resolveAssistantUsagePolicy } from "../supabase/functions/assistant-jobs-worker/assistant-usage-policy.mjs";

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
      AI_MODEL_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
      AI_MODEL_FREE_TIER_CONFIRMED: "true"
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
    env: envFrom({ ERGO_ASSISTANT_ENABLED: "true", ERGO_MODEL_API_KEY: "secret", ERGO_MODEL_FREE_TIER_CONFIRMED: "true" }),
    modelClient: { status: "disabled", async complete() { throw new Error("must not call"); } },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "ready", async complete() { ergoCalls += 1; return { ok: true, content: "OK" }; } },
    requestBody: { testErgo: true }
  });
  assert.equal(ergoCalls, 1);
  assert.equal(diagnostics.ergoProviderReady, true);
  assert.equal(diagnostics.ergoConnectivity, "connected");
});


test("model usage is denied by default until free-tier status or paid usage is explicitly authorized", () => {
  const policy = resolveAssistantUsagePolicy(envFrom());
  assert.equal(policy.textModel.authorized, false);
  assert.equal(policy.imageModel.authorized, false);
  assert.equal(policy.ergoModel.authorized, false);
});

test("free-tier confirmations and paid approvals authorize only their matching model family", () => {
  const policy = resolveAssistantUsagePolicy(envFrom({
    AI_MODEL_FREE_TIER_CONFIRMED: "true",
    AI_IMAGE_PAID_USAGE_APPROVED: "true"
  }));
  assert.equal(policy.textModel.authorized, true);
  assert.equal(policy.textModel.freeTierConfirmed, true);
  assert.equal(policy.textModel.paidUsageApproved, false);
  assert.equal(policy.imageModel.authorized, false);
  assert.equal(policy.imageModel.paidUsageApproved, true);
  assert.equal(policy.ergoModel.authorized, false);
});

test("primary model diagnostics do not probe or report readiness without usage authorization", async () => {
  let probes = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({
      AI_ASSISTANTS_ENABLED: "true",
      AI_MODEL_API_KEY: "secret",
      AI_MODEL_NAME: "gemini-3.1-flash-lite",
      AI_MODEL_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai"
    }),
    modelClient: { status: "ready", async verifyConnection() { probes++; return { ok: true, status: 200 }; } },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled" },
    requestBody: { testProvider: true }
  });
  assert.equal(diagnostics.modelUsageAuthorized, false);
  assert.equal(diagnostics.providerReady, false);
  assert.equal(diagnostics.providerConnectivity, "not_ready");
  assert.equal(probes, 0);
});

test("Ergo diagnostic cannot make a generative request without explicit usage authorization", async () => {
  let calls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({ ERGO_ASSISTANT_ENABLED: "true", ERGO_MODEL_API_KEY: "secret" }),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "ready", async complete() { calls++; return { ok: true, content: "OK" }; } },
    requestBody: { testErgo: true }
  });
  assert.equal(diagnostics.ergoUsageAuthorized, false);
  assert.equal(diagnostics.ergoProviderReady, false);
  assert.equal(diagnostics.ergoConnectivity, "not_ready");
  assert.equal(calls, 0);
});


test("TinyFish Browser and saved profiles stay disabled by policy even when environment flags claim otherwise", async () => {
  let browserCalls = 0;
  const diagnostics = await buildAssistantWorkerDiagnostics({
    env: envFrom({
      TINYFISH_API_KEY: "shared-research-key",
      TINYFISH_ENABLED: "true",
      TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true",
      TINYFISH_BROWSER_PAID_USAGE_APPROVED: "true",
      TINYFISH_PROFILE_REUSE_ENABLED: "true",
      TINYFISH_PROFILE_ID: "prof_testProfile123"
    }),
    modelClient: { status: "disabled" },
    imageExecutor: { status: "disabled" },
    ergoModelClient: { status: "disabled" },
    tinyFishBrowserClient: {
      status: "disabled_by_policy",
      configured: false,
      async runReadOnly() { browserCalls += 1; }
    }
  });
  assert.equal(diagnostics.tinyFishBrowserStatus, "disabled_by_policy");
  assert.equal(diagnostics.tinyFishBrowserConfigured, false);
  assert.equal(diagnostics.tinyFishBrowserApiKeyConfigured, true);
  assert.equal(diagnostics.tinyFishBrowserEnabled, false);
  assert.equal(diagnostics.tinyFishBrowserHobbyFreeTierConfirmed, false);
  assert.equal(diagnostics.tinyFishProfileReuseEnabled, false);
  assert.equal(diagnostics.tinyFishProfileIdConfigured, false);
  assert.equal(diagnostics.tinyFishBrowserPerJobApprovalRequired, false);
  assert.equal(diagnostics.tinyFishBrowserPolicyDisabled, true);
  assert.doesNotMatch(JSON.stringify(diagnostics), /prof_testProfile123/);
  assert.equal(browserCalls, 0);
});


test("diagnostics expose self-hosted Relay readiness without exposing configured secrets", async () => {
  const env = new Map([
    ["SELF_HOSTED_BROWSER_RELAY_SECRET", "never-return-this-secret-value"]
  ]);
  const configured = await buildAssistantWorkerDiagnostics({
    env,
    selfHostedBrowserClient: {
      status: "configured_unverified",
      configured: true,
      connectionVerified: false
    }
  });
  assert.equal(configured.selfHostedBrowserRelayStatus, "configured_unverified");
  assert.equal(configured.selfHostedBrowserRelayConfigured, true);
  assert.equal(configured.selfHostedBrowserRelayConnectionVerified, false);
  assert.equal(configured.selfHostedBrowserRelayReady, false);
  assert.equal(JSON.stringify(configured).includes("never-return-this-secret-value"), false);

  const ready = await buildAssistantWorkerDiagnostics({
    env,
    selfHostedBrowserClient: {
      status: "ready",
      configured: true,
      connectionVerified: true
    }
  });
  assert.equal(ready.selfHostedBrowserRelayReady, true);
});
