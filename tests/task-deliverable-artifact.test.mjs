import test from "node:test";
import assert from "node:assert/strict";
import { buildTaskDeliverableArtifact } from "../supabase/functions/assistant-jobs-worker/task-deliverable-artifact.mjs";

test("task deliverable artifact records a verifiable UTF-8 SHA-256 manifest", async () => {
  const result = await buildTaskDeliverableArtifact({
    title: "ترجمه صفحه محصول",
    capability: "translation",
    content: "سلام دنیا",
    model: "test-model"
  });
  assert.equal(result.ok, true);
  assert.equal(result.content, "سلام دنیا");
  assert.equal(result.metadata.mediaType, "text/markdown; charset=utf-8");
  assert.equal(result.metadata.encoding, "utf-8");
  assert.equal(result.metadata.byteSize, new TextEncoder().encode("سلام دنیا").byteLength);
  assert.match(result.metadata.sha256, /^[a-f0-9]{64}$/);
  assert.equal(result.metadata.humanReviewRequired, true);
  assert.equal(result.metadata.modelReviewIsNotHumanApproval, true);
  assert.equal(result.metadata.storedInProjectAssets, false);
  assert.equal(result.metadata.externallyDelivered, false);
});

test("task deliverable artifact rejects empty and oversized model output", async () => {
  assert.deepEqual(await buildTaskDeliverableArtifact({ content: "  " }), {
    ok: false,
    reason: "task_output_empty"
  });
  const oversized = await buildTaskDeliverableArtifact({ content: "x".repeat(100_001) });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.reason, "task_output_exceeds_limit");
});
