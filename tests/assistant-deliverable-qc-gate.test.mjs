import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolveOwnedDeliverable } from "../lib/assistant-deliverable.mjs";

const ownerId = "11111111-1111-4111-8111-111111111111";
const jobId = "22222222-2222-4222-8222-222222222222";
const leaseId = "33333333-3333-4333-8333-333333333333";
const content = "Synthetic deliverable";
const hash = createHash("sha256").update(content).digest("hex");
const base = "https://project.supabase.co";
const headers = { apikey: "public", Authorization: "Bearer user-token" };

function makeJob(qualityStage = { id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Passed synthetic QC." } }) {
  return { id: jobId, status: "review_required", result: { ok: true, stages: [
    { id: "creative_production", output: { kind: "text_draft", content, artifact: {
      sha256: hash, mediaType: "text/markdown; charset=utf-8", storedInProjectAssets: true,
      storageBucket: "assistant-task-artifacts", storagePath: ownerId + "/" + jobId + "/" + leaseId + "/" + hash + ".md"
    } } },
    ...(qualityStage ? [qualityStage] : [])
  ] } };
}

test("a deliverable requires successful non-empty QC before storage is read", async () => {
  const invalidReviews = [null,
    { id: "quality_review", status: "running", output: { contentPresent: true, review: "Not final." } },
    { id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: false, review: "Empty." } },
    { id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "   " } }
  ];
  for (const quality of invalidReviews) {
    const result = await resolveOwnedDeliverable({ base, headers, ownerId, job: makeJob(quality), fetchImpl: async () => { throw new Error("storage must not be read before successful QC"); } });
    assert.equal(result.ok, false);
    assert.equal(result.status, 409);
  }
});

test("a successfully quality-reviewed private artifact remains resolvable", async () => {
  const bytes = new TextEncoder().encode(content);
  const result = await resolveOwnedDeliverable({ base, headers, ownerId, job: makeJob(), fetchImpl: async () => ({ ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }) });
  assert.equal(result.ok, true);
  assert.equal(result.artifactSha256, hash);
});