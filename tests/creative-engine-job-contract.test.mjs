import test from "node:test";
import assert from "node:assert/strict";
import {
  createCreativeJob,
  transitionCreativeJob,
  getCreativeJobPublicView
} from "../lib/creative-engine/job-contract.mjs";

test("creates a bounded private queued job with a payload digest", () => {
  const created = createCreativeJob({
    ownerId: "owner-a",
    capability: "text",
    payload: { prompt: "Draft a short product description" },
    idempotencyKey: "catalog-item-42"
  }, { now: 1_800_000_000_000 });
  assert.equal(created.ok, true);
  assert.equal(created.job.state, "queued");
  assert.equal(created.job.humanReviewRequired, true);
  assert.equal(created.job.idempotencyKey, "catalog-item-42");
  assert.match(created.job.payloadDigest, /^[a-f0-9]{64}$/);
  assert.equal(created.job.createdAt, "2027-01-15T08:00:00.000Z");
});

test("rejects missing owner, unknown capability, malformed payload and oversized input", () => {
  assert.equal(createCreativeJob({ capability: "text", payload: {} }).reason, "job_owner_invalid");
  assert.equal(createCreativeJob({ ownerId: "a", capability: "unknown", payload: {} }).reason, "job_capability_unsupported");
  assert.equal(createCreativeJob({ ownerId: "a", capability: "text", payload: [] }).reason, "job_payload_invalid");
  assert.equal(createCreativeJob({ ownerId: "a", capability: "text", payload: { prompt: "long" } }, { maxPayloadBytes: 2 }).reason, "job_payload_too_large");
  assert.equal(createCreativeJob({ ownerId: "a", capability: "text", payload: {}, idempotencyKey: "bad key" }).reason, "job_idempotency_key_invalid");
  const circular = {}; circular.self = circular;
  assert.equal(createCreativeJob({ ownerId: "a", capability: "text", payload: circular }).reason, "job_payload_invalid");
});

test("enforces owner isolation and the explicit job state machine", () => {
  const created = createCreativeJob({ ownerId: "owner-a", capability: "image", payload: { prompt: "landscape" } });
  assert.equal(created.ok, true);
  const denied = transitionCreativeJob(created.job, { ownerId: "owner-b", state: "running" });
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "job_owner_mismatch");

  const running = transitionCreativeJob(created.job, { ownerId: "owner-a", state: "running" });
  assert.equal(running.ok, true);
  assert.equal(running.job.attempt, 1);
  const review = transitionCreativeJob(running.job, {
    ownerId: "owner-a",
    state: "review_required",
    result: { assetId: "asset-123" }
  });
  assert.equal(review.ok, true);
  assert.equal(review.job.humanReviewRequired, true);
  assert.deepEqual(review.job.result, { assetId: "asset-123" });
  assert.equal(transitionCreativeJob(review.job, { ownerId: "owner-a", state: "running" }).reason, "job_transition_not_allowed");
});

test("supports safe failure and cancellation without retaining a result", () => {
  const created = createCreativeJob({ ownerId: "owner-a", capability: "translation", payload: { text: "hello" } });
  const failed = transitionCreativeJob(created.job, { ownerId: "owner-a", state: "failed", errorCode: "local_runtime_unavailable" });
  assert.equal(failed.ok, true);
  assert.equal(failed.job.error, "local_runtime_unavailable");
  assert.equal(failed.job.result, null);
  assert.equal(transitionCreativeJob(failed.job, { ownerId: "owner-a", state: "running" }).ok, false);

  const cancelled = transitionCreativeJob(created.job, { ownerId: "owner-a", state: "cancelled" });
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.job.state, "cancelled");
});

test("public job view hides payload and is owner-scoped", () => {
  const created = createCreativeJob({ ownerId: "owner-a", capability: "audio", payload: { prompt: "voiceover" } });
  const view = getCreativeJobPublicView(created.job, "owner-a");
  assert.equal(view.ok, true);
  assert.equal("payload" in view.job, false);
  assert.equal("payloadDigest" in view.job, false);
  assert.equal(getCreativeJobPublicView(created.job, "owner-b").reason, "job_not_found");
});
