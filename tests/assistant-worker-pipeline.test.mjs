import test from "node:test";
import assert from "node:assert/strict";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

test("deployed Edge worker stops all downstream work for an ineligible opportunity", async () => {
  let modelCalls = 0;
  const modelClient = {
    enabled: true,
    async complete() {
      modelCalls++;
      return { ok: true, content: "must not be called" };
    }
  };
  const result = await runAssistantPipeline({
    title: "Blocked opportunity regression",
    sourceUrl: "https://market.example/job",
    countryCheck: "کشور مسدود است",
    citizenshipAcceptance: "تابعیت ایرانی پذیرفته نمی‌شود",
    payout: "USDC",
    deposit: "unknown",
    contentType: "video",
    message: "Create a short product video"
  }, { modelClient });

  assert.equal(result.ok, true);
  assert.equal(result.project.status, "blocked");
  assert.equal(result.project.externalActionsPerformed, false);
  assert.equal(result.modelExecution.status, "skipped_ineligible");
  assert.equal(result.modelExecution.externalCalls, 0);
  assert.equal(modelCalls, 0);
  assert.deepEqual(
    result.stages.map(stage => stage.status),
    ["ineligible", "blocked", "blocked", "blocked", "blocked"]
  );
  assert.ok(result.stages.slice(1).every(stage => !("output" in stage)));
  assert.ok(result.eventLog.every(event => event.modelReviewStatus === "not_run"));
});
