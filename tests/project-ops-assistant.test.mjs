import test from "node:test";
import assert from "node:assert/strict";
import { runProjectOpsAssistant } from "../supabase/functions/assistant-jobs-worker/project-ops-assistant.mjs";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

test("project operations task produces five actionable, non-production stages", () => {
  const result = runProjectOpsAssistant({
    title: "راه‌اندازی دستیارهای توسعه",
    projectGoal: "بررسی worker و ساخت مسیر اجرای تغییرات روی PR",
    projectConstraints: "بدون هزینه، بدون merge و deploy"
  });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "project_ops");
  assert.equal(result.stages.length, 5);
  assert.deepEqual(result.stages.map((stage) => stage.id), [
    "opportunity_triage", "creative_production", "quality_review",
    "delivery_preparation", "earnings_audit"
  ]);
  assert.equal(result.project.externalActionsPerformed, false);
  assert.match(result.executionBoundary, /دسترسی نوشتن/);
  assert.match(result.stages[3].output.deliveryTarget, /Pull Request/);
  assert.match(result.stages[4].output.costPolicy, /هیچ خرید/);
});

test("project operations task rejects empty goals", () => {
  assert.equal(runProjectOpsAssistant({ title: " " }).ok, false);
});

test("strips control characters from project task inputs", () => {
  const result = runProjectOpsAssistant({
    title: "عنوان امن",
    message: "شروع\u0000 ادامه\u001F پایان"
  });
  assert.equal(result.stages[0].output.objective, "شروع  ادامه  پایان");
});

test("project operations never calls an external model even if consent is true", async () => {
  let calls = 0;
  const result = await runAssistantPipeline({
    title: "کار توسعه",
    taskType: "project_ops",
    message: "بازبینی کد و تست",
    allowExternalProcessing: true
  }, {
    modelClient: {
      enabled: true,
      async complete() {
        calls++;
        throw new Error("external model must not be called");
      }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(result.modelExecution.status, "not_applicable");
  assert.equal(calls, 0);
});
