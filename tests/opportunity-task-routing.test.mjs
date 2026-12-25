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
  "opportunity_triage",
  "creative_production",
  "quality_review",
  "delivery_preparation",
  "earnings_audit"
];

test("discovered opportunity jobs run all five deterministic assistant stages without external processing", async () => {
  const local = runLocal(opportunity);
  let calls = 0;
  const worker = await runWorker(opportunity, { opportunityWorkflowEnabled: true,
    modelClient: { enabled: true, status: "ready", complete: async () => { calls++; return { ok: true, content: "advisory" }; } }
  });
  assert.equal(local.ok, true);
  assert.deepEqual(local.stages.map(stage => stage.id), expectedStages);
  assert.deepEqual(worker.stages.map(stage => stage.id), expectedStages);
  assert.equal(worker.modelExecution.status, "consent_required");
  assert.equal(worker.modelExecution.externalCalls, 0);
  assert.equal(calls, 0);
  assert.equal(worker.project.status, "review_required");
  assert.equal(worker.project.externalActionsPerformed, false);
  assert.equal(worker.stages[1].output.executionAllowed, false);
  assert.equal(worker.stages[3].output.uploadPerformed, false);
  assert.equal(worker.stages[4].output.paymentClaimAcceptedAsVerified, false);
});

test("five model advisers run only when the individual opportunity job has explicit consent", async () => {
  const requests = [];
  const result = await runWorker({ ...opportunity, allowExternalProcessing: true }, { opportunityWorkflowEnabled: true,
    modelClient: {
      enabled: true,
      status: "ready",
      complete: async (request) => { requests.push(request); return { ok: true, content: "تحلیل کمکی" }; }
    }
  });
  assert.equal(requests.length, 5);
  assert.equal(result.modelExecution.status, "all_advisories_generated");
  assert.equal(result.modelExecution.externalCalls, 5);
  assert.ok(result.stages.every(stage => stage.modelReview?.status === "advisory_generated"));
  assert.equal(result.project.externalActionsPerformed, false);
  assert.ok(requests.every(request => !request.user.includes("citizenshipAcceptance")));
  assert.ok(requests.every(request => !request.user.includes("phoneVerification")));
});

test("legacy opportunity_scan also runs five local stages but never overrides review-required status", async () => {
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
  assert.match(worker, /payload\?\.opportunityTriageTestMode === true/);
  assert.match(worker, /ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE/);
  assert.match(api, /rawInput\.opportunityTriageTestMode === true/);
  assert.match(api, /ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE === "true"/);
  assert.match(discovery, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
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
