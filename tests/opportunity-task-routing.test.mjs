import test from "node:test";
import assert from "node:assert/strict";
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

test("discovered opportunity jobs stop after triage in the local pipeline", () => {
  const result = runLocal(opportunity);
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "opportunity");
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.project.status, "review_required");
  assert.equal(result.project.externalActionsPerformed, false);
});

test("discovered opportunity jobs stop before creative stages and external model calls in the cloud worker", async () => {
  let calls = 0;
  const modelClient = {
    status: "ready",
    complete: async () => {
      calls += 1;
      throw new Error("opportunity discovery must not call an external model");
    }
  };
  const result = await runWorker(opportunity, { modelClient });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "opportunity");
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.project.status, "review_required");
  assert.equal(result.modelExecution.status, "not_applicable");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(calls, 0);
});

test("the legacy opportunity_scan task type also remains triage-only", async () => {
  const result = await runWorker({ ...opportunity, taskType: "opportunity_scan" }, {
    modelClient: { status: "ready", complete: async () => { throw new Error("must not run"); } }
  });
  assert.deepEqual(result.stages.map(stage => stage.id), ["opportunity_triage"]);
  assert.equal(result.modelExecution.externalCalls, 0);
});
