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
      generatedAt: "2026-12-13T00:00:00.000Z", fileCreated: false, externallyDelivered: false,
      artifact: { sha256: "2d41505b632c2954cf496530aa8e798bb590824e048be32003bc6d5b419f2711" }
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
    fileCreated: false,
    storageBucket: null,
    storagePath: null,
    storedInProjectAssets: false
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


test("rejects missing or mismatched artifact integrity hashes", () => {
  const output = validResult.stages[0].output;
  assert.equal(extractGeneratedTextDeliverable({
    ...validResult,
    stages: [{ id: "creative_production", output: { ...output, artifact: undefined } }]
  }), null);
  assert.equal(extractGeneratedTextDeliverable({
    ...validResult,
    stages: [{ id: "creative_production", output: { ...output, artifact: { sha256: "0".repeat(64) } } }]
  }), null);
});


test("accepts only the owner/job/lease/hash layout used by private artifact storage", async () => {
  const { isOwnedTaskArtifactPath } = await import("../lib/assistant-deliverable-export.mjs");
  const owner = "00000000-0000-4000-8000-000000000001";
  const job = "00000000-0000-4000-8000-000000000002";
  const lease = "00000000-0000-4000-8000-000000000003";
  const hash = "a".repeat(64);
  assert.equal(isOwnedTaskArtifactPath(`${owner}/${job}/${lease}/${hash}.md`, owner, job, hash), true);
  assert.equal(isOwnedTaskArtifactPath(`${owner}/${job}/${hash}.md`, owner, job, hash), false);
  assert.equal(isOwnedTaskArtifactPath(`${owner}/other/${lease}/${hash}.md`, owner, job, hash), false);
  assert.equal(isOwnedTaskArtifactPath(`${owner}/${job}/not-a-lease/${hash}.md`, owner, job, hash), false);
  assert.equal(isOwnedTaskArtifactPath(`${owner}/${job}/${lease}/${"b".repeat(64)}.md`, owner, job, hash), false);
});
