import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

test("platform_review jobs use a dedicated evidence gate and never fall into generic creative production", async () => {
  const result = await runAssistantPipeline({ id:"rollercoin-fixture", title:"RollerCoin", taskType:"platform_review" }, { opportunityWorkflowEnabled: true });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "platform_review");
  assert.equal(result.assessment.status, "review_required");
  assert.deepEqual(result.stages.map(s => s.id), ["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"]);
  assert.equal(result.stages[1].status, "blocked_pending_platform_fit");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.ok(result.limitations.some(x => x.includes("مرور زنده وب")));
});
