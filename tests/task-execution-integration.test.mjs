import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

test("assistant pipeline dispatches general tasks to the dedicated task router", async () => {
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Write a short introduction",
    contentType: "text",
    message: "Write a short introduction for a travel guide.",
    rights: "owned",
    allowExternalProcessing: false
  });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "task_execution");
  assert.equal(result.capability.id, "text");
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.execution.performed, false);
});


test("all five assistant roles execute a supported text task in sequence after per-job consent", async () => {
  const requests = [];
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Write a short introduction",
    contentType: "text",
    message: "Write a short introduction for a travel guide.",
    rights: "owned",
    allowExternalProcessing: true
  }, {
    modelClient: {
      enabled: true,
      status: "ready",
      complete: async (request) => {
        requests.push(request);
        return { ok: true, content: "Deliverable draft " + requests.length, model: "test-model" };
      }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(requests.length, 5);
  assert.equal(result.assistantTeam.status, "five_assistants_completed");
  assert.equal(result.assistantTeam.completed, 5);
  assert.equal(result.assistantTeam.externalCalls, 5);
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.status, "draft_generated_needs_review");
  assert.equal(result.stages.find(stage => stage.id === "creative_production").output.content, "Deliverable draft 3");
  assert.equal(result.stages.find(stage => stage.id === "creative_production").output.producerDraft, "Deliverable draft 2");
  assert.equal(result.stages.find(stage => stage.id === "quality_review").status, "task_quality_reviewed");
  assert.equal(result.stages.find(stage => stage.id === "delivery_preparation").status, "delivery_pack_prepared");
  assert.equal(result.project.externalActionsPerformed, false);
  assert.ok(requests[2].user.includes("draftForReview"));
  assert.ok(requests[3].user.includes("reviewedDraft"));
});

test("worker pauses opportunity discovery unless the explicit discovery action is requested", () => {
  const source = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(source, /requestBody\?\.action === "discover_and_process"/);
  assert.match(source, /Opportunity discovery is paused; existing task jobs only/);
});

test("task execution API accepts a per-job consent flag and task-specific fields", () => {
  const source = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(source, /targetLanguage: 100/);
  assert.match(source, /sourceText: 8000/);
  assert.match(source, /sourceText: payload\.sourceText \|\| ""/);
  assert.match(source, /brief: 4000/);
  assert.match(source, /typeof input\.allowExternalProcessing === "boolean"/);
});

test("task execution UI exposes general task types and explicit external-processing consent", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /value="task_execution"/);
  assert.match(source, /فیلتر الگوهای رایج/);
  assert.match(source, /عبارت بازیابی/);
  assert.match(source, /allowExternalProcessing: aiConsent/);
  assert.match(source, /downloadTaskDraft/);
  assert.match(source, /importTaskTextAttachment/);
  assert.match(source, /accept=".txt,.md,.csv,.json/);
  assert.match(source, /sourceText: form.taskType === "task_execution" \? sourceAttachmentText/);
  assert.match(source, /assetIds: form\.taskType === "task_execution"/);
  assert.match(source, /assetIdsText\.split/);
  assert.match(source, /anchor\.download = safeName \+ "\.md"/);
  assert.match(source, /loadOrderAssets/);
  assert.match(source, /metadataOnly=true/);
  assert.match(source, /orderId: "", assetIdsText: ""/);
  assert.match(source, /api\/production-orders/);
  assert.match(source, /toggleOrderAsset/);
  assert.match(source, /setForm\(current => \(\{ \.\.\.current, orderId: "", assetIdsText: "", checkpointActionType:/);
  assert.match(source, /نمایش فایل‌های ذخیره‌شده این سفارش/);
});


test("task API validates attached assets against the signed-in owner and worker rechecks ownership", () => {
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(api, /assetIds/);
  assert.match(api, /rawInput\.assetIds/);
  assert.match(api, /assetIds\.some/);
  assert.match(api, /owner_id=eq\.\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(api, /verifiedAssetRefs = assetRows\.map/);
  assert.match(api, /payload: \{ \.\.\.input, id, assetRefs: verifiedAssetRefs \}/);
  assert.match(worker, /\.eq\("owner_id", job\.owner_id\)/);
  assert.match(worker, /\.in\("id", assetIds\)/);
  assert.match(worker, /Storage paths and signed URLs are never accepted/);
  assert.match(api, /rawInput\.assetIds/);
  assert.match(api, /assetIds\.some/);
});

test("asset listing supports metadata-only mode without issuing signed URLs", () => {
  const route = readFileSync("app/api/production-orders/[id]/assets/route.ts", "utf8");
  assert.match(route, /metadataOnly/);
  assert.match(route, /assetFields = metadataOnly \?/);
  assert.match(route, /assets: assets\.map/);
  assert.match(route, /file_name: asset\.file_name/);
  assert.match(route, /const withSignedUrls = await Promise\.all/);
});
