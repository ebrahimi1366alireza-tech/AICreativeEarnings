import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isProductionPlanOnly, resolveOwnedDeliverable } from "../lib/assistant-deliverable.mjs";

const ui = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");

test("video/audio capability types remain delivery-ineligible until a real media executor exists", () => {
  assert.equal(isProductionPlanOnly({ result: { capability: { id: "video", outputMode: "production_plan_draft", outputs: ["production_plan"] } } }), true);
  assert.equal(isProductionPlanOnly({ result: { capability: { id: "audio", outputMode: "production_plan_draft", outputs: ["production_plan"] } } }), true);
  assert.equal(isProductionPlanOnly({ payload: { contentType: "video" } }), true);
  assert.equal(isProductionPlanOnly({ result: { capability: { id: "translation", outputMode: "text_draft" } } }), false);
  assert.equal(isProductionPlanOnly({ result: { capability: { id: "video", outputMode: "private_media_draft", outputs: ["private_media"] } } }), true);
});

test("a persisted video plan remains downloadable but is not delivery-eligible", async () => {
  const ownerId = "00000000-0000-4000-8000-000000000099";
  const jobId = "00000000-0000-4000-8000-000000000001";
  const text = "Storyboard and shot list only. No video file generated.";
  const hash = createHash("sha256").update(text, "utf8").digest("hex");
  const job = {
    id: jobId,
    status: "review_required",
    payload: { contentType: "video" },
    result: {
      ok: true,
      capability: { id: "video", outputMode: "production_plan_draft", outputs: ["production_plan"] },
      stages: [{
        id: "creative_production",
        output: {
          kind: "text_draft",
          content: text,
          artifact: {
            sha256: hash,
            storedInProjectAssets: true,
            storageBucket: "assistant-task-artifacts",
            mediaType: "text/markdown; charset=utf-8",
            storagePath: ownerId + "/" + jobId + "/" + "323e4567-e89b-42d3-a456-426614174002" + "/" + hash + ".md"
          }
        }
      }]
    }
  };
  const stored = new TextEncoder().encode(text);
  const resolved = await resolveOwnedDeliverable({
    base: "https://storage.example.invalid",
    headers: {},
    ownerId,
    job,
    fetchImpl: async () => new Response(stored, { status: 200 })
  });
  assert.equal(resolved.ok, true);
  assert.equal(resolved.kind, "production_plan");
  assert.equal(resolved.deliveryEligible, false);
  assert.equal(resolved.output.content, text);
});

test("the assistant queue does not imply external model usage is free", () => {
  assert.match(ui, /صف ابری قواعدمحور · مدل خارجی فقط با رضایت و تأیید هزینه/);
  assert.doesNotMatch(ui, /پردازش ابری قواعدمحور · بدون هزینه مدل/);
});

test("the UI explains plan-only output and hides approval and earnings controls", () => {
  assert.match(ui, /function isPlanOnlyResult/);
  assert.match(ui, /فایل رسانه‌ای نهایی تولید نشده/);
  assert.match(ui, /!isPlanOnlyResult\(item\.result,item\.payload\)/);
  assert.match(ui, /<ManualDeliveryLedger runId=\{item\.id\} \/>/);
});
