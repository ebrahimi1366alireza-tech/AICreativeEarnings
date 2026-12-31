import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runAssistantPipeline as runLocal } from "../lib/assistant-pipeline.mjs";
import { runAssistantPipeline as runWorker } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const opportunity = {
  id: "discovered-opportunity-1",
  title: "Discovered freelance listing",
  taskType: "opportunity",
  sourceUrl: "https://example.org/listing",
  countryCheck: "هنوز بررسی نشده",
  citizenshipAcceptance: "هنوز بررسی نشده",
  phoneVerification: "نامشخص",
  payout: "روش پرداخت و مسیر برداشت هنوز تأیید نشده",
  payoutProvider: "نامشخص",
  withdrawalRoute: "نامشخص",
  deposit: "هنوز بررسی نشده",
  paymentAsset: "نامشخص",
  network: "نامشخص",
  minimum: "نامشخص",
  fee: "نامشخص",
  kyc: "نامشخص",
  evidenceText: "",
  platform: "Taskmarket",
  message: "Public listing description"
};

const expectedStages = [
  "opportunity_triage"
];

test("discovered opportunity jobs run only the first assistant without external processing", async () => {
  const local = runLocal(opportunity);
  let calls = 0;
  const worker = await runWorker(opportunity, { opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async () => { calls++; return { ok: true, content: "advisory" }; } }
  });
  assert.equal(local.ok, true);
  assert.deepEqual(local.stages.map(stage => stage.id), expectedStages);
  assert.deepEqual(worker.stages.map(stage => stage.id), expectedStages);
  assert.equal(worker.modelExecution.status, "not_run");
  assert.equal(worker.modelExecution.externalCalls, 0);
  assert.equal(calls, 0);
  assert.equal(worker.project.status, "review_required");
  assert.equal(worker.project.externalActionsPerformed, false);
  assert.equal(worker.stages.length, 1);
  assert.equal(worker.stages[0].output.triageOnly, true);
});

test("opportunity consent never launches downstream model advisers before triage is complete", async () => {
  const requests = [];
  let researchCalls = 0;
  const result = await runWorker({ ...opportunity, allowExternalProcessing: true }, { opportunityWorkflowEnabled: true,
    modelClient: {
      enabled: true,
      status: "ready",
      complete: async (request) => { requests.push(request); return { ok: true, content: "تحلیل کمکی" }; }
    },
    tinyFishClient: { configured: true, status: "ready", searchAndFetch: async () => { researchCalls++; return { ok: true, status: "completed", sources: [] }; } }
  });
  assert.equal(requests.length, 0);
  assert.equal(researchCalls, 0);
  assert.equal(result.modelExecution.status, "not_run");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.project.externalActionsPerformed, false);
  assert.ok(requests.every(request => !request.user.includes("citizenshipAcceptance")));
  assert.ok(requests.every(request => !request.user.includes("phoneVerification")));
});

test("legacy opportunity_scan also runs only Opportunity Triage and remains review-required", async () => {
  const result = await runWorker({ ...opportunity, taskType: "opportunity_scan" }, { opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async () => ({ ok: true, content: "advisory" }) }
  });
  assert.deepEqual(result.stages.map(stage => stage.id), expectedStages);
  assert.equal(result.project.status, "review_required");
  assert.equal(result.modelExecution.externalCalls, 0);
});

test("worker fails closed for opportunity and unknown workflow jobs while the release gate is off", async () => {
  for (const taskType of ["opportunity", "client_opportunity", "platform_review", "opportunity_scan", "unknown", undefined]) {
    const result = await runWorker({ ...opportunity, taskType });
    assert.equal(result.ok, false);
    assert.ok(["opportunity_workflow_paused", "unsupported_workflow_type"].includes(result.status));
  }
});

test("worker opportunity execution requires the explicit server-side workflow enable flag", async () => {
  const paused = await runWorker(opportunity);
  const enabled = await runWorker(opportunity, { opportunityWorkflowEnabled: true });
  assert.equal(paused.status, "opportunity_workflow_paused");
  assert.equal(enabled.ok, true);
});

test("scheduled opportunity discovery stays disabled while owner-only manual triage remains separately gated", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  const discovery = readFileSync("app/api/opportunities/discover/route.ts", "utf8");
  assert.match(worker, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
  assert.match(worker, /opportunity_scan/);
  assert.match(api, /rawInput\.opportunityTriageTestMode === true/);
  assert.match(api, /ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE === "true"/);
  assert.match(discovery, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
});

test("production worker uses the Deno-pinned transport and keeps TinyFish research disconnected", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(worker, /import \{ pinnedDenoHttpsFetch \}/);
  assert.match(worker, /const tinyFishResearchClient = null/);
  assert.match(worker, /const tinyFishBrowserClient = null/);
  assert.match(worker, /tinyFishClient: null/);
  assert.match(worker, /tinyFishBrowserClient,/);
  assert.match(worker, /nativeEvidenceFetchImpl: pinnedDenoHttpsFetch/);
  assert.doesNotMatch(worker, /createTinyFishResearchClient|createTinyFishBrowserClient/);
});

test("worker normalizes task type before dispatch so whitespace cannot fall through to opportunity routing", async () => {
  const result = await runWorker({
    title: "Whitespace-safe task execution",
    taskType: " task_execution ",
    contentType: "text",
    message: "Prepare a short original paragraph.",
    rights: "owned",
    allowExternalProcessing: false
  });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "task_execution");
  assert.equal(result.capability.id, "text");
});

test("Opportunity Triage interprets fetched official excerpts in one model call and keeps human review", async () => {
  const searches = [];
  let modelCalls = 0;
  const tinyFishClient = {
    status: "ready",
    searchAndFetch: async (query, options) => {
      searches.push({ query, options });
      return {
        ok: true,
        status: "completed",
        sources: [{ title: "Official terms", url: "https://official.example/terms", fetchStatus: "fetched", content: "Iranian passport holders are not accepted for this program. A mandatory subscription fee is required before tasks can be accepted. USDC payouts are processed to an external wallet." }],
        context: "Public terms excerpt"
      };
    }
  };
  const input = {
    ...opportunity,
    sourceUrl: "https://official.example/listing",
    allowExternalProcessing: true,
    allowFreeWebResearch: true,
    evidenceByField: {
      kyc: "https://official.example/kyc",
      payout: "https://official.example/payout",
      sanctions: "https://ofac.treasury.gov/sanctions-programs-and-country-information"
    }
  };
  const result = await runWorker(input, {
    opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async ({ user }) => { modelCalls++; const { evidence } = JSON.parse(user); return { ok: true, model: "test-model", content: JSON.stringify({ fields: evidence.map(item => ({ ...item, status: item.field === "payout" || item.field === "entryCost" ? "confirmed_positive" : "confirmed_negative", value: item.field === "payout" ? "USDC to external wallet" : "explicit restriction or mandatory cost" })) }) }; } },
    tinyFishClient: { ...tinyFishClient, configured: true }
  });
  assert.equal(searches.length, 1);
  assert.equal(searches[0].options.language, "en");
  assert.match(searches[0].query, /official eligibility terms supported countries/);
  assert.doesNotMatch(searches[0].query, /Iranian nationality|Iranian passport|Armenia residence|visitor status/i);
  assert.match(searches[0].query, /USDT USDC withdrawal minimum fees/);
  assert.match(searches[0].query, /mandatory deposit registration fee subscription/);
  assert.deepEqual(searches[0].options.evidenceUrls, [
    { field: "listing", url: "https://official.example/listing" },
    { field: "kyc", url: "https://official.example/kyc" },
    { field: "payout", url: "https://official.example/payout" }
  ]);
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.webResearch.sources.length, 1);
  assert.equal(result.webResearch.independentVerificationPerformed, false);
  assert.equal(result.stages[0].output.status, "review_required");
  assert.equal(result.modelExecution.externalCalls, 1);
  assert.equal(modelCalls, 1);
  assert.equal(result.stages[0].output.evidenceInterpretation.status, "structured_extraction_completed");
  assert.equal(result.stages[0].output.evidenceInterpretation.independentlyVerified, false);
  assert.ok(result.stages[0].output.evidenceInterpretation.riskFlags.includes("possible_explicit_nationality_restriction"));
  assert.ok(result.stages[0].output.evidenceInterpretation.riskFlags.includes("possible_mandatory_upfront_cost"));
  assert.equal(result.stages[0].output.status, "review_required");
  assert.equal(result.project.externalActionsPerformed, false);
});

test("synthetic opportunity fixtures never make outbound research or sanctions requests", async () => {
  let researchCalls = 0;
  let fetchCalls = 0;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetchCalls++; throw new Error("synthetic fixture must not fetch"); };
  try {
    const result = await runWorker({
      ...opportunity,
      syntheticTest: true,
      sanctionsEvidenceQuote: "Iranian nationals are prohibited under this synthetic fixture",
      evidenceByField: { sanctions: "https://ofac.treasury.gov/sanctions-programs-and-country-information" }
    }, {
      opportunityWorkflowEnabled: true,
      tinyFishClient: { configured: true, status: "ready", searchAndFetch: async () => { researchCalls++; return { ok: true, status: "completed", sources: [] }; } }
    });
    assert.equal(researchCalls, 0);
    assert.equal(fetchCalls, 0);
    assert.equal(result.webResearch.status, "synthetic_test_skipped");
    assert.equal(result.officialEvidenceVerification.status, "synthetic_test_skipped");
    assert.equal(result.project.status, "review_required");
    assert.equal(result.project.externalActionsPerformed, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});


test("free-tier web consent runs public research without enabling any external model call", async () => {
  let researchCalls = 0;
  let modelCalls = 0;
  const result = await runWorker({ ...opportunity, allowExternalProcessing: false, allowFreeWebResearch: true }, {
    opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async () => { modelCalls++; return { ok: true, content: "{}" }; } },
    tinyFishClient: {
      configured: true,
      status: "ready",
      searchAndFetch: async () => {
        researchCalls++;
        return { ok: true, status: "completed", sources: [{ title: "Official terms", url: "https://example.org/terms", fetchStatus: "fetched", content: "Public terms excerpt." }], context: "Public terms excerpt." };
      }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(researchCalls, 1);
  assert.equal(modelCalls, 0);
  assert.equal(result.webResearch.status, "completed");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(result.project.externalActionsPerformed, false);
});

test("manual opportunity triage remains safe when free TinyFish research is unavailable", async () => {
  const result = await runWorker({ ...opportunity, sourceUrl: "https://upwork.com/listing", allowExternalProcessing: false, allowFreeWebResearch: true }, {
    opportunityWorkflowEnabled: true,
    tinyFishClient: { configured: true, status: "ready", searchAndFetch: async () => ({ ok: false, status: "wallet_payment_required" }) }
  });
  assert.equal(result.ok, true);
  assert.equal(result.webResearch.provider, "native_https");
  assert.equal(result.webResearch.status, "no_official_urls_provided");
  assert.equal(result.webResearch.providerFallbackReason, "wallet_payment_required");
  assert.equal(result.stages[0].output.status, "review_required");
  assert.equal(result.project.externalActionsPerformed, false);
});


test("local and cloud Opportunity Triage carry explicit Iranian passport rejection", async () => {
  const input = {
    ...opportunity,
    passportAcceptance: { status: "rejected", country: "Iran" }
  };
  const local = runLocal(input);
  const worker = await runWorker(input, { opportunityWorkflowEnabled: true });
  assert.equal(local.project.status, "ineligible");
  assert.equal(worker.project.status, "ineligible");
  assert.match(local.stages[0].output.reason, /پاسپورت یا مدرک هویتی ایرانی/);
  assert.match(worker.stages[0].output.reason, /پاسپورت یا مدرک هویتی ایرانی/);
});

test("local and cloud Opportunity Triage keep caller-supplied sanctions evidence in human review", async () => {
  const input = {
    ...opportunity,
    sanctionsStatus: "applicable sanctions prohibition confirmed",
    sanctionsScope: "iranian_nationality",
    sanctionsEvidenceOfficial: true,
    sanctionsEvidenceQuote: "Iranian nationals are prohibited under this program",
    evidenceByField: { sanctions: "https://ofac.treasury.gov/sanctions-programs-and-country-information" }
  };
  const local = runLocal(input);
  const worker = await runWorker(input, { opportunityWorkflowEnabled: true });
  assert.equal(local.project.status, "review_required");
  assert.equal(worker.project.status, "review_required");
  assert.ok(local.stages[0].output.missingEvidence.includes("sanctions"));
  assert.ok(worker.stages[0].output.missingEvidence.includes("sanctions"));
});

test("unscoped or unverified sanctions evidence remains review-required in both pipelines", async () => {
  const input = {
    ...opportunity,
    sanctionsStatus: "applicable sanctions prohibition confirmed",
    sanctionsScope: "general",
    sanctionsEvidenceOfficial: false,
    sanctionsEvidenceQuote: "Iran is mentioned",
    evidenceByField: { sanctions: "https://official.example/sanctions" }
  };
  const local = runLocal(input);
  const worker = await runWorker(input, { opportunityWorkflowEnabled: true });
  assert.equal(local.project.status, "review_required");
  assert.equal(worker.project.status, "review_required");
});


test("manual triage scopes the public research query and fetches to the supplied platform host", async () => {
  const calls = [];
  const result = await runWorker({ ...opportunity, sourceUrl: "https://www.example.org/jobs/123", allowExternalProcessing: false, allowFreeWebResearch: true }, {
    opportunityWorkflowEnabled: true,
    tinyFishClient: {
      configured: true,
      status: "ready",
      searchAndFetch: async (query, options) => { calls.push({ query, options }); return { ok: true, status: "completed", sources: [], context: "" }; }
    }
  });
  assert.equal(result.ok, true);
  assert.match(calls[0].query, /site:www\.example\.org/);
  assert.equal(calls[0].options.allowedHost, "www.example.org");
});

test("does not run broad public research when an opportunity has no supplied official host", async () => {
  let researchCalls = 0;
  const result = await runWorker({ ...opportunity, sourceUrl: "", allowExternalProcessing: false, allowFreeWebResearch: true }, {
    opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async () => { throw new Error("no evidence means no model call"); } },
    tinyFishClient: { configured: true, status: "ready", searchAndFetch: async () => { researchCalls++; return { ok: true, status: "completed", sources: [] }; } }
  });
  assert.equal(researchCalls, 0);
  assert.equal(result.webResearch.status, "source_host_required");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
});
