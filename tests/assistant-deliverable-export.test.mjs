import test from "node:test";
import assert from "node:assert/strict";
import { extractGeneratedTextDeliverable, safeDeliverableFileName } from "../lib/assistant-deliverable-export.mjs";

const validResult = {
  ok: true,
  taskType: "task_execution",
  execution: { performed: true, outputKind: "text_draft" },
  stages: [
    { id: "creative_production", output: {
      kind: "text_draft", content: "  متن نهایی  ", model: "gemini-test",
      generatedAt: "2026-12-13T00:00:00.000Z", fileCreated: false, externallyDelivered: false
    } },
    { id: "quality_review", status: "task_quality_reviewed" }
  ]
};

test("extracts only an actual generated text deliverable", () => {
  assert.deepEqual(extractGeneratedTextDeliverable(validResult), {
    content: "متن نهایی",
    model: "gemini-test",
    generatedAt: "2026-12-13T00:00:00.000Z",
    qualityReviewed: true,
    externallyDelivered: false,
    fileCreated: false
  });
});

test("rejects opportunity previews, non-text work, and missing drafts", () => {
  assert.equal(extractGeneratedTextDeliverable({ ...validResult, taskType: "opportunity" }), null);
  assert.equal(extractGeneratedTextDeliverable({ ...validResult, execution: { performed: false, outputKind: "none" } }), null);
  assert.equal(extractGeneratedTextDeliverable({ ...validResult, stages: [] }), null);
});

test("produces a safe ASCII attachment filename", () => {
  assert.equal(safeDeliverableFileName("My task / final"), "My-task-final.md");
  assert.equal(safeDeliverableFileName(""), "task-deliverable.md");
});
