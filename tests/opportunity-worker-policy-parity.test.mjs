import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity as assessLocal } from "../lib/opportunity-triage.mjs";
import { assessOpportunity as assessWorker } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";
import { runAssistantPipeline as runLocal } from "../lib/assistant-pipeline.mjs";
import { runAssistantPipeline as runWorker } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const base = {
  sourceUrl: "https://market.example/listing/1",
  countryCheck: "هنوز بررسی نشده",
  citizenshipAcceptance: "هنوز بررسی نشده",
  payout: "نامشخص",
  deposit: "هنوز بررسی نشده",
  paymentAsset: "نامشخص",
  network: "نامشخص",
  minimum: "نامشخص",
  fee: "نامشخص",
  kyc: "نامشخص"
};

test("cloud worker applies exactly the same crypto-only Iranian-document policy as the app", () => {
  const cases = [
    base,
    { ...base, payout: "PayPal / bank transfer", payoutProvider: "PayPal" },
    { ...base, payout: "USDT direct to personal wallet", paymentAsset: "USDT", network: "TRON", kyc: "proof of address and local tax ID" },
    { ...base, payout: "USDC direct to wallet", paymentAsset: "USDC", network: "Base", kyc: "passport and liveness check" }
  ];
  for (const input of cases) assert.deepEqual(assessWorker(input), assessLocal(input));
});

test("unknown opportunity facts remain review_required in both triage implementations", () => {
  assert.equal(assessLocal(base).status, "review_required");
  assert.equal(assessWorker(base).status, "review_required");
});

test("automatically discovered opportunities stop after triage in the local pipeline", () => {
  const result = runLocal({ ...base, id: "local-scan", title: "Candidate listing", taskType: "opportunity_scan" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.project.status, "review_required");
  assert.equal(result.project.externalActionsPerformed, false);
});

test("automatically discovered opportunities stop before production and make zero external model calls in the cloud worker", async () => {
  let calls = 0;
  const modelClient = { status: "ready", complete: async () => { calls += 1; throw new Error("must not call model"); } };
  const result = await runWorker(
    { ...base, id: "worker-scan", title: "Candidate listing", taskType: "opportunity_scan", allowExternalProcessing: true },
    { modelClient }
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.project.status, "review_required");
  assert.equal(result.modelExecution.status, "not_applicable");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(calls, 0);
});
