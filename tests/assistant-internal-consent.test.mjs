import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

const brief = {
  id: "consent-independent-1",
  taskType: "opportunity",
  title: "Sample paid creative order",
  sourceUrl: "https://example.test/order",
  contentType: "image",
  platform: "Client marketplace",
  product: "Product",
  audience: "Customers",
  message: "Create a product image",
  specifications: "Square image",
  rights: "unknown",
  budget: "0",
  payout: "unknown",
  deposit: "unknown",
  kyc: "unknown"
};

test("runs only Opportunity Triage when external model consent is absent", async () => {
  let externalCalls = 0;
  const modelClient = {
    enabled: true,
    status: "ready",
    async complete() {
      externalCalls += 1;
      return { ok: true, content: "should not be called" };
    }
  };

  const result = await runAssistantPipeline(
    { ...brief, allowExternalProcessing: false },
    { modelClient, opportunityWorkflowEnabled: true }
  );

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.stages.map((stage) => stage.id),
    ["opportunity_triage"]
  );
  assert.equal(result.modelExecution.status, "not_run");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(externalCalls, 0);
  assert.ok(result.stages.every((stage) => stage.output !== null && stage.output.triageOnly === true));
  assert.equal(result.project.externalActionsPerformed, false);
});

test("does not invoke any model or downstream assistant in triage-only mode", async () => {
  const result = await runAssistantPipeline(
    { ...brief, allowExternalProcessing: false },
    { opportunityWorkflowEnabled: true, modelClient: { enabled: true, status: "ready", async complete() {
      throw new Error("External model call must not happen");
    } } }
  );

  assert.deepEqual(result.stages.map((stage) => stage.id), ["opportunity_triage"]);
  assert.equal(result.stages[0].modelReview, undefined);
  assert.equal(result.stages[0].output.triageOnly, true);
  assert.equal(result.modelExecution.externalCalls, 0);
});
