import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  enqueueCreativeJob, claimCreativeJob, heartbeatCreativeJob,
  recoverExpiredCreativeJobs, getCreativeQueuedJob, listCreativeQueuedJobs, finishCreativeJob
} from "../lib/creative-engine/job-queue.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-queue-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("persists bounded owner-scoped jobs and hides payloads in public reads", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "private prompt" } }, { root });
  assert.equal(created.ok, true);
  const read = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root });
  assert.equal(read.ok, true);
  assert.equal("payload" in read.job, false);
  assert.equal((await getCreativeQueuedJob({ ownerId: "owner-b", jobId: created.job.jobId }, { root })).reason, "creative_job_not_found");
  assert.equal((await listCreativeQueuedJobs({ ownerId: "owner-a" }, { root })).total, 1);
});

test("enforces a bounded pending queue", async (t) => {
  const root = await fixture(t);
  const options = { root, maxPending: 1 };
  const first = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "one" } }, options);
  const second = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "two" } }, options);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.reason, "creative_queue_full");
});

test("atomically claims a job once across concurrent workers", async (t) => {
  const root = await fixture(t);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "image", payload: { prompt: "landscape" } }, { root });
  const claims = await Promise.all([
    claimCreativeJob({ ownerId: "owner-a", workerId: "worker-1" }, { root }),
    claimCreativeJob({ ownerId: "owner-a", workerId: "worker-2" }, { root })
  ]);
  assert.equal(claims.filter((item) => item.ok && item.job).length, 1);
  assert.equal(claims.filter((item) => item.ok && item.job === null).length, 1);
});

test("supports worker heartbeat and completion into human review", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "draft" } }, { root });
  const claimed = await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-a" }, { root });
  assert.equal(claimed.job.jobId, created.job.jobId);
  assert.equal(claimed.job.state, "running");
  const beat = await heartbeatCreativeJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root });
  assert.equal(beat.ok, true);
  const finished = await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, state: "review_required",
    result: { draft: "generated text" }
  }, { root });
  assert.equal(finished.ok, true);
  assert.equal(finished.job.state, "review_required");
  assert.equal(finished.job.humanReviewRequired, true);
  assert.equal((await listCreativeQueuedJobs({ ownerId: "owner-a" }, { root })).jobs[0].state, "review_required");
});

test("does not allow another owner to heartbeat or finish a job", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "private" } }, { root });
  await claimCreativeJob({ ownerId: "owner-a" }, { root });
  assert.equal((await heartbeatCreativeJob({ ownerId: "owner-b", jobId: created.job.jobId }, { root })).ok, false);
  assert.equal((await finishCreativeJob({ ownerId: "owner-b", jobId: created.job.jobId, state: "failed" }, { root })).ok, false);
});

test("moves expired worker leases to failed rather than risking duplicate execution", async (t) => {
  const root = await fixture(t);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "one-shot task" } }, { root });
  await claimCreativeJob({ ownerId: "owner-a" }, { root, leaseMs: 1000 });
  const ownerHash = (await import("node:crypto")).createHash("sha256").update("owner-a").digest("hex");
  const runningFile = path.join(root, ownerHash, "running", created.job.jobId + ".json");
  const job = JSON.parse(await readFile(runningFile, "utf8"));
  job.leaseUntil = new Date(Date.now() - 5000).toISOString();
  await writeFile(runningFile, JSON.stringify(job), { mode: 0o600 });
  const recovered = await recoverExpiredCreativeJobs({ ownerId: "owner-a" }, { root });
  assert.equal(recovered.ok, true);
  assert.equal(recovered.recovered, 1);
  const read = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, { root });
  assert.equal(read.job.state, "failed");
  assert.equal(read.job.error, "worker_lease_expired");
});

test("rejects unsafe queue root permissions and invalid queue configuration", async (t) => {
  const root = await fixture(t);
  const { chmod } = await import("node:fs/promises");
  await chmod(root, 0o755);
  const created = await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "x" } }, { root });
  assert.equal(created.ok, false);
  assert.equal(created.reason, "creative_queue_unavailable");
  const invalid = await enqueueCreativeJob({ ownerId: "owner-b", capability: "text", payload: {} }, { root: path.join(root, "private"), maxPending: 0 });
  assert.equal(invalid.reason, "creative_queue_config_invalid");
});

test("returns not-found for an owner with no queue directory", async (t) => {
  const root = await fixture(t);
  const result = await getCreativeQueuedJob({ ownerId: "never-enqueued", jobId: "00000000-0000-4000-8000-000000000000" }, { root });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_job_not_found");
});
