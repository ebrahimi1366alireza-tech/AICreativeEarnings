import test from "node:test";
import assert from "node:assert/strict";
import { extractGeneratedTextDeliverable, isValidPrivateTextArtifactPath, safeDeliverableFileName } from "../lib/assistant-deliverable-export.mjs";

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


test("validates private text download paths with the active lease-token segment", () => {
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const jobId = "22222222-2222-4222-8222-222222222222";
  const leaseToken = "33333333-3333-4333-8333-333333333333";
  const sha256 = "a".repeat(64);
  const storagePath = `${ownerId}/${jobId}/${leaseToken}/${sha256}.md`;

  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath, sha256 }), true);
  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath: `${ownerId}/${jobId}/${sha256}.md`, sha256 }), false);
  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath: `other-owner/${jobId}/${leaseToken}/${sha256}.md`, sha256 }), false);
  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath: `${ownerId}/other-job/${leaseToken}/${sha256}.md`, sha256 }), false);
  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath: `${ownerId}/${jobId}/not-a-lease/${sha256}.md`, sha256 }), false);
  assert.equal(isValidPrivateTextArtifactPath({ ownerId, jobId, storagePath, sha256: "b".repeat(64) }), false);
});
