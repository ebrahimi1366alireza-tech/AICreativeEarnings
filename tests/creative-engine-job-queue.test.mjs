import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  enqueueCreativeJob, claimCreativeJob, heartbeatCreativeJob,
  recoverExpiredCreativeJobs, getCreativeQueuedJob, listCreativeQueuedJobs, finishCreativeJob, cancelCreativeJob, retryFailedCreativeJob
} from "../lib/creative-engine/job-queue.mjs";

const KEY = "a".repeat(64);

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-queue-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("persists bounded owner-scoped jobs and hides payloads in public reads", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "private prompt" } }, { root, encryptionKey: KEY });
  assert.equal(created.ok, true);
  const read = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root, encryptionKey: KEY });
  assert.equal(read.ok, true);
  assert.equal("payload" in read.job, false);
  const ownerHash = (await import("node:crypto")).createHash("sha256").update("owner-a").digest("hex");
  const stored = await readFile(path.join(root, ownerHash, "queued", created.job.jobId + ".json"), "utf8");
  assert.equal(stored.includes("private prompt"), false);
  assert.equal(JSON.parse(stored).payloadEncrypted.version, 1);
  const claimed = await claimCreativeJob({ ownerId: "owner-a" }, { root, encryptionKey: KEY });
  assert.equal(claimed.job.payload.prompt, "private prompt");
  assert.equal((await getCreativeQueuedJob({ ownerId: "owner-b", jobId: created.job.jobId }, { root, encryptionKey: KEY })).reason, "creative_job_not_found");
  assert.equal((await listCreativeQueuedJobs({ ownerId: "owner-a" }, { root, encryptionKey: KEY })).total, 1);
});

test("enforces a bounded pending queue", async (t) => {
  const root = await fixture(t);
  const options = { root, maxPending: 1, encryptionKey: KEY };
  const first = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "one" } }, options);
  const second = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "two" } }, options);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.reason, "creative_queue_full");
});

test("atomically claims a job once across concurrent workers", async (t) => {
  const root = await fixture(t);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "image", payload: { prompt: "landscape" } }, { root, encryptionKey: KEY });
  const claims = await Promise.all([
    claimCreativeJob({ ownerId: "owner-a", workerId: "worker-1" }, { root, encryptionKey: KEY }),
    claimCreativeJob({ ownerId: "owner-a", workerId: "worker-2" }, { root, encryptionKey: KEY })
  ]);
  assert.equal(claims.filter((item) => item.ok && item.job).length, 1);
  assert.equal(claims.filter((item) => item.ok && item.job === null).length, 1);
});

test("supports worker heartbeat and completion into human review", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "draft" } }, { root, encryptionKey: KEY });
  const claimed = await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, { root, encryptionKey: KEY });
  assert.equal(claimed.job.jobId, created.job.jobId);
  assert.equal(claimed.job.state, "running");
  const beat = await heartbeatCreativeJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root, encryptionKey: KEY });
  assert.equal(beat.ok, true);
  const finished = await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, state: "review_required",
    result: { draft: "generated text" }
  }, { root, encryptionKey: KEY });
  assert.equal(finished.ok, true);
  assert.equal(finished.job.state, "review_required");
  assert.equal(finished.job.humanReviewRequired, true);
  assert.equal((await listCreativeQueuedJobs({ ownerId: "owner-a" }, { root, encryptionKey: KEY })).jobs[0].state, "review_required");
});

test("heartbeat requires the encryption key and returns a safe public job", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-heartbeat", capability: "text", payload: { prompt: "private heartbeat input" }
  }, { root, encryptionKey: KEY });
  await claimCreativeJob({ ownerId: "owner-heartbeat", workerId: "worker-a" }, { root, encryptionKey: KEY });
  const missingKey = await heartbeatCreativeJob({
    ownerId: "owner-heartbeat", jobId: created.job.jobId
  }, { root });
  assert.equal(missingKey.ok, false);
  assert.equal(missingKey.reason, "creative_queue_encryption_key_missing");
  const beat = await heartbeatCreativeJob({
    ownerId: "owner-heartbeat", jobId: created.job.jobId
  }, { root, encryptionKey: KEY });
  assert.equal(beat.ok, true);
  assert.equal("payload" in beat.job, false);
  assert.equal("payloadEncrypted" in beat.job, false);
});

test("fences heartbeat and completion to the worker that owns the active lease", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "lease" } }, { root, encryptionKey: KEY });
  await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, { root, encryptionKey: KEY });
  const staleBeat = await heartbeatCreativeJob({ ownerId: "owner-a", jobId: created.job.jobId, workerId: "worker-b" }, { root, encryptionKey: KEY });
  assert.equal(staleBeat.ok, false);
  assert.equal(staleBeat.reason, "creative_worker_lease_lost");
  const staleFinish = await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, workerId: "worker-b",
    state: "review_required", result: { draft: "stale result" }
  }, { root, encryptionKey: KEY });
  assert.equal(staleFinish.ok, false);
  assert.equal(staleFinish.reason, "creative_worker_lease_lost");
  const validFinish = await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, workerId: "worker-a",
    state: "review_required", result: { draft: "current result" }
  }, { root, encryptionKey: KEY });
  assert.equal(validFinish.ok, true);
  assert.equal(validFinish.job.result.draft, "current result");
});

test("does not allow another owner to heartbeat or finish a job", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "private" } }, { root, encryptionKey: KEY });
  await claimCreativeJob({ ownerId: "owner-a" }, { root, encryptionKey: KEY });
  assert.equal((await heartbeatCreativeJob({ ownerId: "owner-b", jobId: created.job.jobId }, { root, encryptionKey: KEY })).ok, false);
  assert.equal((await finishCreativeJob({ ownerId: "owner-b", jobId: created.job.jobId, state: "failed" }, { root, encryptionKey: KEY })).ok, false);
});

test("moves expired worker leases to failed rather than risking duplicate execution", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "one-shot task" } }, { root, encryptionKey: KEY });
  await claimCreativeJob({ ownerId: "owner-a" }, { root, leaseMs: 1000, encryptionKey: KEY });
  const ownerHash = (await import("node:crypto")).createHash("sha256").update("owner-a").digest("hex");
  const runningFile = path.join(root, ownerHash, "running", created.job.jobId + ".json");
  const job = JSON.parse(await readFile(runningFile, "utf8"));
  job.leaseUntil = new Date(Date.now() - 5000).toISOString();
  await writeFile(runningFile, JSON.stringify(job), { mode: 0o600 });
  const recovered = await recoverExpiredCreativeJobs({ ownerId: "owner-a" }, { root, encryptionKey: KEY });
  assert.equal(recovered.ok, true);
  assert.equal(recovered.recovered, 1);
  const read = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root, encryptionKey: KEY });
  assert.equal(read.job.state, "failed");
  assert.equal(read.job.error, "worker_lease_expired");
});

test("rejects unsafe queue root permissions and invalid queue configuration", async (t) => {
  const root = await fixture(t);
  const { chmod } = await import("node:fs/promises");
  await chmod(root, 0o755);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "x" } }, { root, encryptionKey: KEY });
  assert.equal(created.ok, false);
  assert.equal(created.reason, "creative_queue_unavailable");
  const invalid = await enqueueCreativeJob({ ownerId: "owner-b", capability: "text", payload: {} }, { root: path.join(root, "private"), maxPending: 0, encryptionKey: KEY });
  assert.equal(invalid.reason, "creative_queue_config_invalid");
});

test("returns not-found for an owner with no queue directory", async (t) => {
  const root = await fixture(t);
  const result = await getCreativeQueuedJob({ ownerId: "never-enqueued", jobId: "00000000-0000-4000-8000-000000000000" }, { root, encryptionKey: KEY });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_job_not_found");
});

test("refuses to persist payloads without a valid encryption key", async (t) => {
  const root = await fixture(t);
  const result = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "must not be stored" } }, { root });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_queue_encryption_key_missing");
});

test("new owner queue initializes safely for an idle worker", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const claimed = await claimCreativeJob({ ownerId: "new-owner" }, options);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.job, null);
  const listed = await listCreativeQueuedJobs({ ownerId: "new-owner" }, options);
  assert.equal(listed.ok, true);
  assert.equal(listed.total, 0);
  const recovered = await recoverExpiredCreativeJobs({ ownerId: "new-owner" }, options);
  assert.deepEqual(recovered, { ok: true, recovered: 0 });
});

test("owner-scoped idempotency returns the existing job and rejects payload conflicts", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const input = {
    ownerId: "owner-a", capability: "text",
    payload: { brief: "same request" }, idempotencyKey: "submission-001"
  };
  const first = await enqueueCreativeJob(input, options);
  const duplicate = await enqueueCreativeJob(input, options);
  assert.equal(first.ok, true);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.deduplicated, true);
  assert.equal(duplicate.job.jobId, first.job.jobId);

  const conflict = await enqueueCreativeJob({
    ...input, payload: { brief: "different request" }
  }, options);
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, "creative_job_idempotency_conflict");

  const otherOwner = await enqueueCreativeJob({
    ...input, ownerId: "owner-b"
  }, options);
  assert.equal(otherOwner.ok, true);
  assert.notEqual(otherOwner.job.jobId, first.job.jobId);
});

test("concurrent duplicate submissions with one idempotency key create only one job", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const input = {
    ownerId: "owner-concurrent", capability: "text",
    payload: { brief: "same concurrent request" }, idempotencyKey: "concurrent-key-01"
  };
  const results = await Promise.all(Array.from({ length: 12 }, () => enqueueCreativeJob(input, options)));
  assert.equal(results.every(result => result.ok), true);
  assert.equal(new Set(results.map(result => result.job.jobId)).size, 1);
  assert.equal(results.filter(result => result.deduplicated === false).length, 1);
  const listed = await listCreativeQueuedJobs({ ownerId: "owner-concurrent" }, options);
  assert.equal(listed.total, 1);
});

test("cancels queued and review-required jobs but never interrupts an active worker lease", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const queued = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "cancel before execution" }
  }, options);
  const cancelled = await cancelCreativeJob({
    ownerId: "owner-a", jobId: queued.job.jobId
  }, options);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.job.state, "cancelled");
  assert.equal(cancelled.job.result, null);

  const active = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "active work" }
  }, options);
  await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, options);
  const activeCancel = await cancelCreativeJob({
    ownerId: "owner-a", jobId: active.job.jobId
  }, options);
  assert.equal(activeCancel.ok, false);
  assert.equal(activeCancel.reason, "creative_job_already_running");

  const reviewed = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "reviewed draft" }
  }, options);
  await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, options);
  await finishCreativeJob({
    ownerId: "owner-a", jobId: reviewed.job.jobId, workerId: "worker-a",
    state: "review_required", result: { draft: "draft for review" }
  }, options);
  const reviewCancel = await cancelCreativeJob({
    ownerId: "owner-a", jobId: reviewed.job.jobId
  }, options);
  assert.equal(reviewCancel.ok, true);
  assert.equal(reviewCancel.job.state, "cancelled");
  assert.equal(reviewCancel.job.result, null);
});


test("retries only allowlisted transient failures within a bounded attempt budget", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY, maxAttempts: 2 };
  const created = await enqueueCreativeJob({
    ownerId: "owner-retry", capability: "text", payload: { prompt: "retry safely" }
  }, options);
  await claimCreativeJob({ ownerId: "owner-retry", workerId: "worker-a" }, options);
  const failed = await finishCreativeJob({
    ownerId: "owner-retry", jobId: created.job.jobId, workerId: "worker-a",
    state: "failed", errorCode: "local_runtime_unavailable"
  }, options);
  assert.equal(failed.ok, true);

  const retried = await retryFailedCreativeJob({
    ownerId: "owner-retry", jobId: created.job.jobId
  }, options);
  assert.equal(retried.ok, true);
  assert.equal(retried.job.state, "queued");
  assert.equal(retried.job.attempt, 1);
  assert.equal(retried.remainingAttempts, 1);

  const claimedAgain = await claimCreativeJob({
    ownerId: "owner-retry", workerId: "worker-b"
  }, options);
  assert.equal(claimedAgain.job.jobId, created.job.jobId);
  assert.equal(claimedAgain.job.attempt, 2);
  await finishCreativeJob({
    ownerId: "owner-retry", jobId: created.job.jobId, workerId: "worker-b",
    state: "failed", errorCode: "local_runtime_unavailable"
  }, options);
  const exhausted = await retryFailedCreativeJob({
    ownerId: "owner-retry", jobId: created.job.jobId
  }, options);
  assert.equal(exhausted.ok, false);
  assert.equal(exhausted.reason, "creative_job_retry_limit_reached");
});

test("refuses retries for non-transient errors and for another owner", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "do not retry" }
  }, options);
  await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, options);
  await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, workerId: "worker-a",
    state: "failed", errorCode: "creative_worker_result_invalid"
  }, options);
  const denied = await retryFailedCreativeJob({ ownerId: "owner-b", jobId: created.job.jobId }, options);
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "creative_job_not_found");
  const permanent = await retryFailedCreativeJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(permanent.ok, false);
  assert.equal(permanent.reason, "creative_job_error_not_retryable");
});


test("refuses to requeue a transient failure when its encrypted input is corrupted", async (t) => {
  const root = await fixture(t);
  const options = { root, encryptionKey: KEY };
  const created = await enqueueCreativeJob({
    ownerId: "owner-corrupt", capability: "text", payload: { prompt: "integrity matters" }
  }, options);
  await claimCreativeJob({ ownerId: "owner-corrupt", workerId: "worker-a" }, options);
  await finishCreativeJob({
    ownerId: "owner-corrupt", jobId: created.job.jobId, workerId: "worker-a",
    state: "failed", errorCode: "local_runtime_unavailable"
  }, options);
  const ownerHash = (await import("node:crypto")).createHash("sha256").update("owner-corrupt").digest("hex");
  const failedPath = path.join(root, ownerHash, "failed", created.job.jobId + ".json");
  const record = JSON.parse(await readFile(failedPath, "utf8"));
  record.payloadEncrypted.data = Buffer.from("tampered").toString("base64");
  await writeFile(failedPath, JSON.stringify(record), { mode: 0o600 });
  const retry = await retryFailedCreativeJob({ ownerId: "owner-corrupt", jobId: created.job.jobId }, options);
  assert.equal(retry.ok, false);
  assert.equal(retry.reason, "creative_job_payload_unavailable");
  const stillFailed = await getCreativeQueuedJob({ ownerId: "owner-corrupt", jobId: created.job.jobId }, options);
  assert.equal(stillFailed.job.state, "failed");
});
